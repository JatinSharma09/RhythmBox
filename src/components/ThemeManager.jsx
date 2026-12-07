import { useEffect, useState } from "react";
import { settingsManager } from "../services/settingsManager";
import { applyThemeToDocument } from "../utils/theme";
import { extractArtworkColors } from "../utils/artworkColors";
import { usePlayerState } from "../context/PlayerContext";

const ThemeManager = () => {
  const { currentSong } = usePlayerState();
  const [settings, setSettings] = useState(() => settingsManager.getSettings());
  const [dynamicHex, setDynamicHex] = useState(null);

  useEffect(() => {
    return settingsManager.subscribe(setSettings);
  }, []);

  useEffect(() => {
    if (settings.accentColor !== "adaptive" || !currentSong?.image) {
      setDynamicHex(null);
      return;
    }
    let cancelled = false;
    extractArtworkColors(currentSong.image, currentSong.title || "").then((palette) => {
      if (!cancelled && palette?.primary) {
        setDynamicHex(palette.primary);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [settings.accentColor, currentSong?.image, currentSong?.title]);

  useEffect(() => {
    applyThemeToDocument({
      ...settings,
      dynamicAccentHex: dynamicHex,
    });
  }, [settings, dynamicHex]);

  useEffect(() => {
    const mediaQuery =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null;

    if (!mediaQuery) return;
    const handleSystemChange = () => {
      const current = settingsManager.getSettings();
      if (current.theme === "system") {
        applyThemeToDocument({ ...current, dynamicAccentHex: dynamicHex });
      }
    };
    mediaQuery.addEventListener("change", handleSystemChange);
    return () => mediaQuery.removeEventListener("change", handleSystemChange);
  }, [dynamicHex]);

  return null;
};

export default ThemeManager;
