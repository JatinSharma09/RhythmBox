import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "framer-motion";
import {
  MdSpeaker,
  MdCheck,
  MdRefresh,
  MdHeadphones,
  MdExpandMore,
} from "react-icons/md";
import audioEngine, { isAudioOutputSelectionSupported } from "../services/audioEngine";
import { settingsManager } from "../services/settingsManager";
import { useToast } from "../context/ToastContext";
import { createPointerSheenHandler } from "../utils/pointerSheen";
import { EASE_OUT_BEZIER, EASE_EXIT_BEZIER } from "../utils/motion";

/**
 * Lightweight Audio Output Device Picker.
 * Renders nothing on unsupported browsers (e.g., iOS Safari).
 * Supports:
 * - `variant="popover"` (Desktop Player dock)
 * - `variant="menu"` (Collapsible dropdown row inside FullScreenPlayer three-dots menu)
 * - `variant="settings"` (Audio section inside Settings)
 */
const AudioOutputPicker = ({
  variant = "popover",
  darkOverlay = false,
  expanded,
  onToggle,
  onSelect,
  className = "",
}) => {
  const supported = isAudioOutputSelectionSupported();
  const { addToast } = useToast();

  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = expanded !== undefined ? expanded : internalOpen;
  const setIsOpen = useCallback(
    (next) => {
      if (onToggle) {
        onToggle(next);
      } else {
        setInternalOpen((prev) => (typeof next === "function" ? next(prev) : next));
      }
    },
    [onToggle]
  );

  const [devices, setDevices] = useState([]);
  const [activeDeviceId, setActiveDeviceId] = useState(
    () => settingsManager.getSettings().audioOutputDeviceId || "default"
  );
  const [loading, setLoading] = useState(false);
  const [detectStatus, setDetectStatus] = useState("idle");
  const [popoverCoords, setPopoverCoords] = useState(null);

  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const handlePointerMove = useMemo(() => createPointerSheenHandler(), []);

  const hasSelectAudioOutput =
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.selectAudioOutput === "function";
  const hasGetUserMedia =
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function";

  const refreshDevices = useCallback(async () => {
    if (!supported) return;
    setLoading(true);
    try {
      const list = await audioEngine.getAudioOutputDevices();
      setDevices(list);
      if (list.length > 0) {
        setDetectStatus("detected");
      }
    } finally {
      setLoading(false);
    }
  }, [supported]);

  useEffect(() => {
    if (!supported) return undefined;
    return settingsManager.subscribe((s) => {
      setActiveDeviceId(s.audioOutputDeviceId || "default");
    });
  }, [supported]);

  useEffect(() => {
    if (!supported || (!isOpen && variant !== "settings")) return undefined;
    refreshDevices();
    return undefined;
  }, [supported, isOpen, variant, refreshDevices]);

  const updatePopoverPosition = useCallback(() => {
    if (typeof window === "undefined" || !triggerRef.current) return;
    const triggerRect = triggerRef.current.getBoundingClientRect();
    const dockEl = triggerRef.current.closest(".rb-dock");
    const dockRect = dockEl ? dockEl.getBoundingClientRect() : triggerRect;

    const gap = 12;
    const right = Math.max(12, window.innerWidth - Math.min(dockRect.right, triggerRect.right + 28));
    if (darkOverlay) {
      setPopoverCoords({
        top: triggerRect.bottom + 8,
        right: Math.max(12, window.innerWidth - triggerRect.right),
      });
    } else {
      setPopoverCoords({
        bottom: window.innerHeight - dockRect.top + gap,
        right,
      });
    }
  }, [darkOverlay]);

  useEffect(() => {
    if (!isOpen || variant !== "popover") return undefined;
    updatePopoverPosition();

    const handleKey = (e) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleClickOutside = (e) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target) &&
        (!popoverRef.current || !popoverRef.current.contains(e.target))
      ) {
        setIsOpen(false);
      }
    };
    window.addEventListener("resize", updatePopoverPosition);
    window.addEventListener("scroll", updatePopoverPosition, true);
    document.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("resize", updatePopoverPosition);
      window.removeEventListener("scroll", updatePopoverPosition, true);
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, variant, setIsOpen, updatePopoverPosition]);

  if (!supported) return null;

  const handleSelectDevice = async (deviceId, label) => {
    const ok = await audioEngine.setAudioOutputDevice(deviceId);
    if (ok) {
      setActiveDeviceId(deviceId);
      addToast(`Audio output: ${label}`, "info", 2000);
      onSelect?.(deviceId, label);
    }
    if (variant === "popover") {
      setIsOpen(false);
    }
  };

  const handleDetectOrPick = async () => {
    setLoading(true);
    try {
      const result = await audioEngine.promptSelectAudioOutput();
      if (!result || typeof result !== "object") return;

      if (Array.isArray(result.devices)) {
        setDevices(result.devices);
      }
      setDetectStatus(result.status || "idle");

      if (result.status === "selected" && result.deviceId) {
        setActiveDeviceId(result.deviceId);
        addToast(`Audio output: ${result.label}`, "info", 2000);
        onSelect?.(result.deviceId, result.label);
        if (variant === "popover") setIsOpen(false);
      } else if (result.status === "detected") {
        const count = result.devices?.length || 0;
        addToast(
          count > 0
            ? `Found ${count} audio output ${count === 1 ? "device" : "devices"}`
            : "Audio outputs refreshed",
          "success",
          2200
        );
      } else if (result.status === "permission-denied") {
        addToast(
          "Allow microphone permission so your browser can list Bluetooth & speakers",
          "error",
          3600
        );
      } else if (result.status === "no-mic") {
        addToast(
          "No microphone detected to unlock output listing — switch via OS sound settings",
          "info",
          3600
        );
      } else if (result.status === "empty") {
        addToast("No extra audio output devices reported by browser", "info", 2600);
      }
    } finally {
      setLoading(false);
    }
  };

  const options = [{ deviceId: "default", label: "System Default" }, ...devices];
  const activeOption = options.find((o) => o.deviceId === activeDeviceId) || options[0];

  const actionLabel = hasSelectAudioOutput
    ? "Pick"
    : hasGetUserMedia && devices.length === 0
    ? "Detect"
    : "Refresh";

  let statusHint = null;
  if (detectStatus === "permission-denied") {
    statusHint = "Permission denied — allow Microphone access in site settings to list Bluetooth & speakers.";
  } else if (detectStatus === "no-mic") {
    statusHint = "Browser requires a microphone to list speakers. Switch Bluetooth output in OS sound settings.";
  } else if (devices.length === 0 && detectStatus === "empty") {
    statusHint = "Only System Default is reported by this browser.";
  } else if (devices.length === 0 && !hasSelectAudioOutput && hasGetUserMedia) {
    statusHint = "Click Detect to allow your browser to list Bluetooth headphones & speakers.";
  }

  if (variant === "settings") {
    return (
      <div className={`space-y-2.5 py-4 border-b border-line ${className}`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-ink flex items-center gap-2">
              <MdHeadphones size={17} className="text-primary" />
              Audio Output Device
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              Switch playback between connected speakers or Bluetooth headphones.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDetectOrPick}
            className="rb-pressable inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-tint hover:bg-tint-hover border border-line text-xs font-semibold text-ink transition-colors cursor-pointer flex-shrink-0"
          >
            <MdRefresh size={14} className={loading ? "animate-spin" : ""} />
            <span>{actionLabel}</span>
          </button>
        </div>

        <select
          aria-label="Audio output device"
          value={activeDeviceId}
          onChange={(e) => {
            const nextId = e.target.value;
            const match = options.find((o) => o.deviceId === nextId);
            handleSelectDevice(nextId, match?.label || "System Default");
          }}
          className="w-full rb-card rounded-2xl px-4 py-3 text-sm text-ink focus:outline-none focus:border-primary/50 transition-colors cursor-pointer"
        >
          {options.map((opt) => (
            <option key={opt.deviceId} value={opt.deviceId} className="bg-elevated text-ink">
              {opt.label}
            </option>
          ))}
        </select>

        {statusHint && (
          <p className="text-[11px] text-ink-muted leading-snug">{statusHint}</p>
        )}
      </div>
    );
  }

  if (variant === "menu") {
    return (
      <div className={className}>
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-white/90 hover:bg-white/10 transition-colors text-left cursor-pointer min-h-[40px]"
        >
          <span className="flex items-center gap-3 min-w-0">
            <MdSpeaker size={18} className="text-white/75 flex-shrink-0" />
            <span className="truncate">Audio Output</span>
          </span>
          <span className="flex items-center gap-1 text-[11px] text-white/55 flex-shrink-0 max-w-[105px]">
            <span className="truncate">
              {activeOption.deviceId === "default" ? "Default" : activeOption.label}
            </span>
            <MdExpandMore
              size={18}
              className={`flex-shrink-0 transition-transform duration-200 ${
                isOpen ? "rotate-180" : ""
              }`}
            />
          </span>
        </button>

        {isOpen && (
          <div className="mt-1 mb-1.5 mx-1 p-1.5 rounded-xl bg-white/[0.06] border border-white/10 space-y-1">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/55">
                Devices
              </span>
              <button
                type="button"
                onClick={handleDetectOrPick}
                className="min-h-[24px] inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white transition-colors cursor-pointer"
              >
                <MdRefresh size={13} className={loading ? "animate-spin" : ""} />
                <span>{actionLabel}</span>
              </button>
            </div>

            <div className="max-h-40 overflow-y-auto space-y-0.5">
              {options.map((opt) => {
                const isSelected = activeDeviceId === opt.deviceId;
                return (
                  <button
                    key={opt.deviceId}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => handleSelectDevice(opt.deviceId, opt.label)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs font-medium transition-colors cursor-pointer min-h-[32px] ${
                      isSelected
                        ? "bg-primary/20 text-primary font-semibold"
                        : "text-white/90 hover:bg-white/10"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <MdCheck size={15} className="flex-shrink-0 text-primary" />}
                  </button>
                );
              })}
            </div>

            {statusHint && (
              <p className="px-2 pt-1 pb-0.5 text-[10px] text-white/55 leading-snug">
                {statusHint}
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  const popoverNode =
    typeof document !== "undefined"
      ? createPortal(
          <AnimatePresence>
            {isOpen && popoverCoords && (
              <div
                ref={popoverRef}
                style={{
                  position: "fixed",
                  bottom: popoverCoords.bottom,
                  top: popoverCoords.top,
                  right: popoverCoords.right,
                  zIndex: 85,
                }}
              >
                <m.div
                  role="menu"
                  aria-label="Audio output devices"
                  onPointerMove={handlePointerMove}
                  initial={{
                    opacity: 0,
                    transform: darkOverlay
                      ? "translate3d(0, -6px, 0) scale(0.96)"
                      : "translate3d(0, 8px, 0) scale(0.96)",
                  }}
                  animate={{ opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }}
                  exit={{
                    opacity: 0,
                    transform: darkOverlay
                      ? "translate3d(0, -4px, 0) scale(0.96)"
                      : "translate3d(0, 6px, 0) scale(0.96)",
                    transition: { duration: 0.14, ease: EASE_EXIT_BEZIER },
                  }}
                  transition={{ duration: 0.2, ease: EASE_OUT_BEZIER }}
                  className={`w-[min(19rem,calc(100vw-2rem))] rounded-3xl rb-dock rb-pointer-glass overflow-hidden p-2 ${
                    darkOverlay ? "origin-top-right text-white" : "origin-bottom-right text-ink"
                  }`}
                >
                  <div
                    className={`flex items-center justify-between px-3 pt-1.5 pb-2.5 border-b ${
                      darkOverlay ? "border-white/10" : "border-line"
                    }`}
                  >
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider ${
                        darkOverlay ? "text-white/65" : "text-ink-subtle"
                      }`}
                    >
                      Audio Output
                    </span>
                    <button
                      type="button"
                      onClick={handleDetectOrPick}
                      aria-label="Detect or choose audio output device"
                      className={`rb-pressable min-h-[24px] inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                        darkOverlay
                          ? "bg-white/10 hover:bg-white/20 text-white"
                          : "bg-tint hover:bg-tint-hover border border-line text-ink"
                      }`}
                    >
                      <MdRefresh size={13} className={loading ? "animate-spin" : ""} />
                      <span>{actionLabel}</span>
                    </button>
                  </div>

                  <div className="max-h-60 overflow-y-auto py-1.5 space-y-1 custom-scrollbar">
                    {options.map((opt) => {
                      const isSelected = activeDeviceId === opt.deviceId;
                      return (
                        <button
                          key={opt.deviceId}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isSelected}
                          onClick={() => handleSelectDevice(opt.deviceId, opt.label)}
                          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-2xl text-left text-xs transition-colors cursor-pointer min-h-[36px] ${
                            darkOverlay
                              ? isSelected
                                ? "bg-primary/20 text-primary font-semibold"
                                : "text-white/90 hover:bg-white/10 font-medium"
                              : isSelected
                              ? "bg-primary/15 text-primary font-semibold"
                              : "text-ink hover:bg-tint font-medium"
                          }`}
                        >
                          <span className="truncate">{opt.label}</span>
                          {isSelected && (
                            <MdCheck size={16} className="flex-shrink-0 text-primary" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {statusHint && (
                    <p
                      className={`px-3 pt-2 pb-1 text-[11px] leading-snug border-t ${
                        darkOverlay ? "border-white/10 text-white/60" : "border-line text-ink-muted"
                      }`}
                    >
                      {statusHint}
                    </p>
                  )}
                </m.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Select audio output device"
        aria-expanded={isOpen}
        aria-haspopup="menu"
        title="Audio Output Device"
        className={`rb-pressable cursor-pointer ${
          darkOverlay
            ? `rb-fs-pill rb-glass-pill rb-pointer-glass rb-pill-refract w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 ${
                isOpen ? "rb-fs-pill-active" : "text-white"
              }`
            : `min-h-[24px] p-2 rounded-full transition-colors ${
                isOpen
                  ? "bg-primary/15 text-primary"
                  : "text-ink-muted hover:text-ink hover:bg-tint"
              }`
        }`}
      >
        <MdSpeaker size={19} />
      </button>

      {popoverNode}
    </div>
  );
};

export default AudioOutputPicker;
