import React, { useState, useEffect, useRef } from "react";
import { extractArtworkColors } from "../utils/artworkColors";

/**
 * Converts a #RRGGBB hex color into an rgba() string so gradients feather smoothly
 * to transparent without expensive real-time CSS filter: blur() passes.
 */
function hexToRgba(hex, alpha) {
  if (typeof hex !== "string" || !hex.startsWith("#")) {
    return `rgba(59, 130, 246, ${alpha})`;
  }
  const normalized =
    hex.length === 4
      ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
      : hex;
  if (normalized.length !== 7) {
    return `rgba(59, 130, 246, ${alpha})`;
  }
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  if ([r, g, b].some(Number.isNaN)) {
    return `rgba(59, 130, 246, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Cache bounded number of generated 96x96 pre-blurred artwork data URLs
const MAX_WASH_CACHE = 40;
const washTextureCache = new Map();

function setBoundedWashCache(key, value) {
  if (!key || !value) return;
  if (washTextureCache.size >= MAX_WASH_CACHE) {
    const oldestKey = washTextureCache.keys().next().value;
    if (oldestKey !== undefined) washTextureCache.delete(oldestKey);
  }
  washTextureCache.set(key, value);
}

/**
 * Generates a one-time 96x96 pre-blurred texture from album art (with palette fallback).
 * Bilinear GPU upscaling smooths pixels automatically with zero runtime blur passes.
 */
async function buildArtworkWashDataUrl(imageUrl, palette, cacheKey) {
  if (washTextureCache.has(cacheKey)) {
    return washTextureCache.get(cacheKey);
  }
  if (typeof document === "undefined") return null;

  const paintPaletteTexture = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#09090B";
    ctx.fillRect(0, 0, 96, 96);

    const drawBlob = (x, y, radius, color, alpha) => {
      const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
      grad.addColorStop(0, hexToRgba(color, alpha));
      grad.addColorStop(0.55, hexToRgba(color, alpha * 0.42));
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 96, 96);
    };

    ctx.globalCompositeOperation = "screen";
    drawBlob(22, 24, 68, palette.primary, 0.85);
    drawBlob(76, 28, 62, palette.secondary, 0.78);
    drawBlob(46, 78, 72, palette.accent, 0.72);
    ctx.globalCompositeOperation = "source-over";

    return canvas.toDataURL("image/jpeg", 0.84);
  };

  if (!imageUrl || typeof window === "undefined" || !window.Image) {
    const fallbackUrl = paintPaletteTexture();
    setBoundedWashCache(cacheKey, fallbackUrl);
    return fallbackUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    let settled = false;

    const finish = (url) => {
      if (settled) return;
      settled = true;
      setBoundedWashCache(cacheKey, url);
      resolve(url);
    };

    const timer = setTimeout(() => {
      finish(paintPaletteTexture());
    }, 1500);

    img.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 96;
        canvas.height = 96;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          finish(paintPaletteTexture());
          return;
        }
        ctx.fillStyle = "#09090B";
        ctx.fillRect(0, 0, 96, 96);
        // Apply a one-time blur on a tiny 96x96 surface when supported
        if ("filter" in ctx) {
          ctx.filter = "blur(9px) saturate(1.45) brightness(0.82)";
        }
        ctx.drawImage(img, -10, -10, 116, 116);
        ctx.filter = "none";

        const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
        finish(dataUrl);
      } catch {
        // Fallback when image host blocks cross-origin canvas export
        finish(paintPaletteTexture());
      }
    };

    img.onerror = () => {
      clearTimeout(timer);
      finish(paintPaletteTexture());
    };

    img.src = imageUrl;
  });
}

/**
 * 15fps Micro-Canvas Fluid Lava renderer (128x128 upscaled cleanly via GPU bilinear filtering)
 */
const MicroLavaCanvas = ({ palette, isAnimated }) => {
  const canvasRef = useRef(null);
  const phaseRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return undefined;

    const size = 128;
    const drawFrame = (t) => {
      ctx.fillStyle = "#09090B";
      ctx.fillRect(0, 0, size, size);

      const blobs = [
        {
          x: size * (0.35 + 0.24 * Math.sin(t * 0.42)),
          y: size * (0.34 + 0.22 * Math.cos(t * 0.35)),
          r: size * 0.68,
          color: palette.primary,
          alpha: 0.72,
        },
        {
          x: size * (0.68 + 0.22 * Math.cos(t * 0.31 + 1.4)),
          y: size * (0.42 + 0.24 * Math.sin(t * 0.48 + 0.8)),
          r: size * 0.64,
          color: palette.secondary,
          alpha: 0.66,
        },
        {
          x: size * (0.48 + 0.26 * Math.sin(t * 0.27 + 2.6)),
          y: size * (0.72 + 0.2 * Math.cos(t * 0.39 + 1.9)),
          r: size * 0.72,
          color: palette.accent,
          alpha: 0.62,
        },
      ];

      ctx.globalCompositeOperation = "screen";
      for (const b of blobs) {
        const grad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        grad.addColorStop(0, hexToRgba(b.color, b.alpha));
        grad.addColorStop(0.5, hexToRgba(b.color, b.alpha * 0.38));
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
      }
      ctx.globalCompositeOperation = "source-over";
    };

    // Always render initial frame so paused state looks rich immediately
    drawFrame(phaseRef.current);

    if (!isAnimated) return undefined;

    let rafId = null;
    let lastTick = performance.now();
    const frameInterval = 1000 / 15; // 15fps cap (~75% fewer frames than 60fps)

    const loop = (now) => {
      rafId = requestAnimationFrame(loop);
      const elapsed = now - lastTick;
      if (elapsed < frameInterval) return;
      lastTick = now - (elapsed % frameInterval);
      phaseRef.current += elapsed * 0.00055;
      drawFrame(phaseRef.current);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [palette, isAnimated]);

  return (
    <canvas
      ref={canvasRef}
      width={128}
      height={128}
      className="absolute inset-0 w-full h-full object-cover"
    />
  );
};

const AppleMusicBackground = ({
  currentSong,
  isPlaying = true,
  isOverlayOpen = false,
  mode = "static-ambient",
  className = "",
}) => {
  const [palette, setPalette] = useState({
    primary: "#1e3a8a",
    secondary: "#4c1d95",
    accent: "#064e3b",
    glow: "rgba(59, 130, 246, 0.45)",
  });
  const [washUrl, setWashUrl] = useState(null);
  const [glassTier, setGlassTier] = useState(() =>
    typeof document !== "undefined"
      ? document.documentElement.dataset.glassTier || "high"
      : "high"
  );
  const [isTabVisible, setIsTabVisible] = useState(
    typeof document !== "undefined" ? document.visibilityState !== "hidden" : true
  );

  const imageUrl = currentSong?.image || "";
  const trackKey = (currentSong?.title || "") + (currentSong?.artist || "");

  useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
      return undefined;
    }
    const root = document.documentElement;
    const syncTier = () => {
      setGlassTier(root.dataset.glassTier || "high");
    };
    syncTier();
    const observer = new MutationObserver(syncTier);
    observer.observe(root, { attributes: true, attributeFilter: ["data-glass-tier"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let isCancelled = false;
    extractArtworkColors(imageUrl, trackKey).then((colors) => {
      if (!isCancelled && colors) {
        setPalette(colors);
      }
    });
    return () => {
      isCancelled = true;
    };
  }, [imageUrl, trackKey]);

  const effectiveMode =
    glassTier === "lite"
      ? "lite-solid"
      : glassTier === "balanced" && mode !== "minimal-dark"
      ? "static-ambient"
      : mode;

  useEffect(() => {
    if (effectiveMode !== "artwork-wash") return undefined;
    let isCancelled = false;
    const cacheKey = `${imageUrl}::${palette.primary}::${palette.secondary}`;
    buildArtworkWashDataUrl(imageUrl, palette, cacheKey).then((url) => {
      if (!isCancelled && url) {
        setWashUrl(url);
      }
    });
    return () => {
      isCancelled = true;
    };
  }, [effectiveMode, imageUrl, palette]);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const onVisChange = () => {
      setIsTabVisible(document.visibilityState !== "hidden");
    };
    document.addEventListener("visibilitychange", onVisChange);
    return () => document.removeEventListener("visibilitychange", onVisChange);
  }, []);

  const isAnimated = isPlaying && isTabVisible && !isOverlayOpen && glassTier === "high";
  const playState = isAnimated ? "running" : "paused";

  const staticGradient = [
    `radial-gradient(ellipse 85% 75% at 15% 18%, ${hexToRgba(palette.primary, 0.62)} 0%, ${hexToRgba(palette.primary, 0.16)} 46%, transparent 74%)`,
    `radial-gradient(ellipse 80% 70% at 88% 24%, ${hexToRgba(palette.secondary, 0.56)} 0%, ${hexToRgba(palette.secondary, 0.14)} 48%, transparent 75%)`,
    `radial-gradient(ellipse 90% 75% at 48% 92%, ${hexToRgba(palette.accent, 0.54)} 0%, ${hexToRgba(palette.accent, 0.12)} 50%, transparent 76%)`,
  ].join(", ");

  const liteSolidTint = `linear-gradient(155deg, ${hexToRgba(palette.primary, 0.42)} 0%, ${hexToRgba(palette.secondary, 0.28)} 52%, #09090B 100%)`;

  return (
    <div
      aria-hidden="true"
      data-bg-mode={effectiveMode}
      className={`absolute inset-0 overflow-hidden pointer-events-none select-none bg-[#09090B] ${className}`}
    >
      {effectiveMode === "lite-solid" && (
        <div
          className="absolute inset-0 transition-colors duration-500"
          style={{ background: liteSolidTint }}
        />
      )}

      {effectiveMode === "artwork-wash" && (
        <div
          className="rb-ambient-loop absolute -inset-[12%] transition-opacity duration-700"
          style={{
            backgroundImage: washUrl ? `url("${washUrl}")` : staticGradient,
            backgroundSize: "cover",
            backgroundPosition: "center",
            animation: "rbFluidOrb1 36s ease-in-out infinite",
            animationPlayState: playState,
          }}
        />
      )}

      {effectiveMode === "micro-lava" && (
        <MicroLavaCanvas palette={palette} isAnimated={isAnimated} />
      )}

      {effectiveMode === "static-ambient" && (
        <div
          className="absolute inset-0 transition-opacity duration-700"
          style={{ backgroundImage: staticGradient }}
        />
      )}

      {effectiveMode === "apple-music" && (
        <>
          <div
            className="rb-ambient-loop absolute -top-[18%] -left-[18%] w-[95vw] h-[95vw] max-w-[780px] max-h-[780px] rounded-full transition-opacity duration-700"
            style={{
              background: `radial-gradient(circle, ${hexToRgba(palette.primary, 0.56)} 0%, ${hexToRgba(palette.primary, 0.18)} 38%, transparent 70%)`,
              animation: "rbFluidOrb1 28s ease-in-out infinite",
              animationPlayState: playState,
            }}
          />

          <div
            className="rb-ambient-loop absolute top-[2%] -right-[20%] w-[90vw] h-[90vw] max-w-[740px] max-h-[740px] rounded-full transition-opacity duration-700"
            style={{
              background: `radial-gradient(circle, ${hexToRgba(palette.secondary, 0.5)} 0%, ${hexToRgba(palette.secondary, 0.16)} 40%, transparent 70%)`,
              animation: "rbFluidOrb2 34s ease-in-out infinite",
              animationPlayState: playState,
            }}
          />

          <div
            className="rb-ambient-loop absolute -bottom-[22%] left-[8%] w-[100vw] h-[100vw] max-w-[820px] max-h-[820px] rounded-full transition-opacity duration-700"
            style={{
              background: `radial-gradient(circle, ${hexToRgba(palette.accent, 0.48)} 0%, ${hexToRgba(palette.accent, 0.14)} 42%, transparent 72%)`,
              animation: "rbFluidOrb3 40s ease-in-out infinite",
              animationPlayState: playState,
            }}
          />
        </>
      )}

      {/* Artwork-aware Contrast Vignette Overlay for >= 4.5:1 Readability */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(0, 0, 0, var(--rb-scrim-alpha, 0.36)) 0%, rgba(0, 0, 0, calc(var(--rb-scrim-alpha, 0.36) * 0.68)) 48%, rgba(0, 0, 0, 0.76) 100%)",
        }}
      />
    </div>
  );
};

export default React.memo(AppleMusicBackground);
