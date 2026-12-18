import React, { useEffect, useState } from "react";
import { settingsManager } from "../services/settingsManager";
import {
  applyThemeToDocument,
  resolveEffectiveTheme,
  resolveEffectiveGlassTier,
} from "../utils/theme";
import { extractArtworkColors, resolveArtworkContrastTokens } from "../utils/artworkColors";
import { usePlayerState } from "../context/PlayerContext";

const ThemeManager = () => {
  const { currentSong } = usePlayerState();
  const [settings, setSettings] = useState(() => settingsManager.getSettings());
  const [artworkPalette, setArtworkPalette] = useState(null);
  const [, setOsPrefTick] = useState(0);

  useEffect(() => {
    return settingsManager.subscribe(setSettings);
  }, []);

  useEffect(() => {
    if (!currentSong?.image && !currentSong?.title) {
      setArtworkPalette(null);
      return;
    }
    let cancelled = false;
    extractArtworkColors(currentSong.image || "", currentSong.title || "").then((palette) => {
      if (!cancelled) {
        setArtworkPalette(palette || null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentSong?.image, currentSong?.title]);

  useEffect(() => {
    const prefersDark =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
        : true;
    const effectiveTheme = resolveEffectiveTheme(settings.theme, prefersDark);
    const artworkContrast = artworkPalette
      ? resolveArtworkContrastTokens(artworkPalette, effectiveTheme)
      : null;

    applyThemeToDocument({
      ...settings,
      dynamicAccentHex:
        settings.accentColor === "adaptive" ? artworkPalette?.primary || null : null,
      artworkContrast,
    });
  }, [settings, artworkPalette]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const queries = [
      window.matchMedia("(prefers-color-scheme: dark)"),
      window.matchMedia("(prefers-reduced-motion: reduce)"),
      window.matchMedia("(prefers-reduced-transparency: reduce)"),
    ];
    const handleOsChange = () => {
      setOsPrefTick((n) => n + 1);
      const current = settingsManager.getSettings();
      const prefersDark = queries[0].matches;
      const effectiveTheme = resolveEffectiveTheme(current.theme, prefersDark);
      const artworkContrast = artworkPalette
        ? resolveArtworkContrastTokens(artworkPalette, effectiveTheme)
        : null;
      applyThemeToDocument({
        ...current,
        dynamicAccentHex:
          current.accentColor === "adaptive" ? artworkPalette?.primary || null : null,
        artworkContrast,
      });
    };

    queries.forEach((mq) => mq.addEventListener("change", handleOsChange));
    return () => {
      queries.forEach((mq) => mq.removeEventListener("change", handleOsChange));
    };
  }, [artworkPalette]);

  const showSvgRefraction =
    settings.surfaceStyle === "liquid" &&
    resolveEffectiveGlassTier(settings.glassQuality) === "high";

  if (!showSvgRefraction) return null;

  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      className="fixed w-0 h-0 pointer-events-none overflow-hidden"
    >
      <defs>
        <filter id="rb-glass-refract" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.012"
            numOctaves="1"
            seed="3"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="3"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
};

export default ThemeManager;
