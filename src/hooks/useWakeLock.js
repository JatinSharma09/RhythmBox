import { useState, useEffect, useRef, useCallback } from "react";

/**
 * Lightweight Screen Wake Lock hook (`navigator.wakeLock`).
 * Requests a screen wake lock only when `shouldKeepAwake` is true and the tab is visible,
 * guards against concurrent requests, retries on user gesture if transiently blocked,
 * re-acquires on visibility restore, and releases cleanly on unmount.
 */
export function useWakeLock(shouldKeepAwake = false) {
  const isSecure = typeof window === "undefined" ? true : window.isSecureContext !== false;
  const hasApi =
    typeof navigator !== "undefined" &&
    Boolean(navigator.wakeLock && typeof navigator.wakeLock.request === "function");
  const isSupported = isSecure && hasApi;

  const [isActive, setIsActive] = useState(false);
  const [reason, setReason] = useState(() => {
    if (!isSecure) return "insecure";
    if (!hasApi) return "unsupported";
    return null;
  });

  const sentinelRef = useRef(null);
  const acquiringRef = useRef(false);
  const mountedRef = useRef(true);

  const release = useCallback(async () => {
    const sentinel = sentinelRef.current;
    sentinelRef.current = null;
    if (mountedRef.current) {
      setIsActive(false);
      setReason((prev) => (prev === "blocked" ? null : prev));
    }
    if (sentinel && !sentinel.released) {
      try {
        await sentinel.release();
      } catch {
        // Ignore release errors when browser already dropped the lock
      }
    }
  }, []);

  const acquire = useCallback(async () => {
    if (!isSupported || !shouldKeepAwake) return;
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    if (sentinelRef.current && !sentinelRef.current.released) return;
    if (acquiringRef.current) return;

    acquiringRef.current = true;
    try {
      const sentinel = await navigator.wakeLock.request("screen");
      if (!mountedRef.current || !shouldKeepAwake) {
        sentinel.release().catch(() => {});
        return;
      }

      sentinelRef.current = sentinel;
      setIsActive(true);
      setReason(null);

      sentinel.addEventListener("release", () => {
        if (sentinelRef.current === sentinel) {
          sentinelRef.current = null;
        }
        if (mountedRef.current) {
          setIsActive(false);
        }
      });
    } catch {
      // OS low-battery mode, browser policy, or missing gesture can block wake lock
      if (mountedRef.current) {
        setIsActive(false);
        setReason("blocked");
      }
    } finally {
      acquiringRef.current = false;
    }
  }, [isSupported, shouldKeepAwake]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      release();
    };
  }, [release]);

  useEffect(() => {
    if (!isSupported) {
      if (mountedRef.current) {
        setIsActive(false);
        setReason(!isSecure ? "insecure" : "unsupported");
      }
      return undefined;
    }

    if (shouldKeepAwake) {
      acquire();
    } else {
      release();
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && shouldKeepAwake) {
        acquire();
      } else if (document.visibilityState !== "visible") {
        release();
      }
    };

    // Retry once on user gesture if a mobile browser transiently rejected the lock
    const handlePointerRetry = () => {
      if (shouldKeepAwake && document.visibilityState === "visible" && !sentinelRef.current) {
        acquire();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    document.addEventListener("pointerdown", handlePointerRetry, { passive: true });
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      document.removeEventListener("pointerdown", handlePointerRetry);
    };
  }, [isSupported, isSecure, shouldKeepAwake, acquire, release]);

  return { isActive, isSupported, reason };
}

export default useWakeLock;
