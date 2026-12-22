/**
 * RhythmBox Settings & Data Management Service
 * Provides centralized preferences storage, live subscriptions,
 * backup export/import (JSON portability), and storage usage tracking.
 */

import { getPresetGains, matchEqPreset, normalizeEqBands } from "./equalizer";
import {
  normalizeTheme,
  normalizeSurfaceStyle,
  normalizeGlassIntensity,
  normalizeGlassQuality,
  normalizeAccentColor,
} from "../utils/theme";

const STORAGE_KEYS = {
  AUDIO_QUALITY: "rhythmbox_audio_quality",
  LYRICS_PROVIDER: "rhythmbox_lyrics_provider",
  LYRICS_WORD_BY_WORD: "rhythmbox_lyrics_word_by_word",
  LYRICS_FONT_SIZE: "rhythmbox_lyrics_font_size",
  LYRICS_ALIGNMENT: "rhythmbox_lyrics_alignment",
  KEEP_SCREEN_AWAKE_LYRICS: "rhythmbox_keep_screen_awake_lyrics",
  AUDIO_OUTPUT_DEVICE_ID: "rhythmbox_audio_output_device_id",
  BG_VISUALIZER: "rhythmbox_bg_visualizer",
  PROGRESS_BAR_STYLE: "rhythmbox_progress_bar_style",
  AUTOPLAY: "rhythmbox_autoplay",
  CROSSFADE_DURATION: "rhythmbox_crossfade_duration",
  VOLUME_NORMALIZATION: "rhythmbox_volume_normalization",
  QUEUE_PERSISTENCE: "rhythmbox_queue_persistence",
  EQ_ENABLED: "rhythmbox_eq_enabled",
  EQ_PRESET: "rhythmbox_eq_preset",
  EQ_BANDS: "rhythmbox_eq_bands",
  THEME: "rhythmbox_theme",
  SURFACE_STYLE: "rhythmbox_surface_style",
  GLASS_INTENSITY: "rhythmbox_glass_intensity",
  GLASS_QUALITY: "rhythmbox_glass_quality",
  ACCENT_COLOR: "rhythmbox_accent_color",
};

export const BG_VISUALIZER_OPTIONS = [
  {
    id: "static-ambient",
    label: "Static Ambient Mesh",
    shortLabel: "Static Ambient",
    badge: "Default • 0% GPU",
    description: "Single-layer cover color glow that crossfades on track change.",
  },
  {
    id: "artwork-wash",
    label: "Artwork Wash (96px)",
    shortLabel: "Artwork Wash",
    badge: "Ultra-Low GPU",
    description: "One-time 96px offscreen cover blur + gentle single-layer drift.",
  },
  {
    id: "micro-lava",
    label: "Micro-Lava (15fps)",
    shortLabel: "Micro-Lava",
    badge: "15fps Canvas",
    description: "128px upscaled organic swirling mesh capped at 15fps.",
  },
  {
    id: "apple-music",
    label: "Fluid Mesh (CSS)",
    shortLabel: "Fluid Mesh",
    badge: "CSS Orbs",
    description: "Multi-orb radial gradients animated via GPU transforms.",
  },
  {
    id: "minimal-dark",
    label: "Minimal Dark Glass",
    shortLabel: "Minimal Dark",
    badge: "Zero Overhead",
    description: "Pure obsidian backdrop for maximum battery saving.",
  },
];

const VALID_BG_MODES = new Set(BG_VISUALIZER_OPTIONS.map((o) => o.id));

export function normalizeBgVisualizer(value) {
  return VALID_BG_MODES.has(value) ? value : "static-ambient";
}

export const PROGRESS_BAR_OPTIONS = [
  {
    id: "m3-split",
    label: "M3 Split-Track",
    shortLabel: "Split-Track",
    badge: "Default",
    description: "Rounded active and inactive bars with a crisp gap around the vertical pill thumb and end stop dot.",
  },
  {
    id: "m3-wavy",
    label: "M3 Expressive Wavy",
    shortLabel: "Wavy",
    badge: "Animated",
    description: "Scrolling sine wave while playing that flattens smoothly when paused (static on Lite tier).",
  },
  {
    id: "glass-pill",
    label: "Thick Glass Pill",
    shortLabel: "Glass Pill",
    badge: "Continuous",
    description: "Apple Music–style continuous rounded fill with a thick translucent pill track and subtle sheen.",
  },
];

const VALID_PROGRESS_BAR_STYLES = new Set(PROGRESS_BAR_OPTIONS.map((o) => o.id));

export function normalizeProgressBarStyle(value) {
  return VALID_PROGRESS_BAR_STYLES.has(value) ? value : "m3-split";
}

export const CROSSFADE_OPTIONS = [
  { id: 0, label: "Off" },
  { id: 2, label: "2s" },
  { id: 4, label: "4s" },
  { id: 6, label: "6s" },
];

const VALID_CROSSFADES = new Set(CROSSFADE_OPTIONS.map((o) => o.id));

export function normalizeCrossfadeDuration(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  if (VALID_CROSSFADES.has(num)) return num;
  if (num < 3) return 2;
  if (num < 5) return 4;
  return 6;
}

export const LYRICS_ALIGNMENT_OPTIONS = [
  { id: "default", label: "Default" },
  { id: "left", label: "Left" },
  { id: "center", label: "Center" },
];

const VALID_LYRICS_ALIGNMENTS = new Set(LYRICS_ALIGNMENT_OPTIONS.map((o) => o.id));

export function normalizeLyricsAlignment(value) {
  return VALID_LYRICS_ALIGNMENTS.has(value) ? value : "default";
}

export const FONT_SIZE_TO_SCALE = {
  compact: 0.85,
  normal: 1.0,
  large: 1.25,
  "extra-large": 1.5,
};

export const SCALE_TO_FONT_SIZE = (scale) => {
  const num = parseFloat(scale);
  if (isNaN(num)) return "normal";
  if (num <= 0.9) return "compact";
  if (num <= 1.1) return "normal";
  if (num <= 1.35) return "large";
  return "extra-large";
};

const DEFAULT_SETTINGS = {
  audioQuality: "320kbps", // '320kbps' | '160kbps' | '96kbps'
  lyricsProvider: "auto", // 'auto' | 'LRCLIB' | 'Apple Music' | ...
  karaokeHighlight: true, // boolean
  lyricsFontSize: "normal", // 'compact' | 'normal' | 'large' | 'extra-large'
  lyricsScale: 1.0, // float
  lyricsAlignment: "default", // 'default' | 'left' | 'center'
  keepScreenAwakeLyrics: true, // boolean
  audioOutputDeviceId: "default", // string deviceId
  bgVisualizer: "static-ambient", // 'static-ambient' | 'artwork-wash' | 'micro-lava' | 'apple-music' | 'minimal-dark'
  progressBarStyle: "m3-split", // 'm3-split' | 'm3-wavy' | 'glass-pill'
  autoplay: true, // boolean
  crossfadeDuration: 0, // 0 | 2 | 4 | 6 (seconds)
  volumeNormalization: false, // boolean
  queuePersistence: true, // boolean
  eqEnabled: false, // boolean
  eqPreset: "flat", // 'flat' | 'bass-boost' | 'vocal' | 'pop' | 'rock' | 'electronic' | 'treble' | 'custom'
  eqBands: [0, 0, 0, 0, 0], // dB values in [-12, 12]
  theme: "obsidian", // 'obsidian' | 'amoled' | 'light' | 'system'
  surfaceStyle: "simple", // 'simple' | 'liquid'
  glassIntensity: "balanced", // 'subtle' | 'balanced' | 'deep'
  glassQuality: "auto", // 'auto' | 'high' | 'balanced' | 'lite'
  accentColor: "emerald", // 'emerald' | 'cobalt' | 'violet' | 'rose' | 'cyan' | 'amber' | 'adaptive'
};

class SettingsManager {
  constructor() {
    this.subscribers = new Set();
  }

  /**
   * Get all current user settings merged with defaults
   */
  getSettings() {
    try {
      const audioQuality = localStorage.getItem(STORAGE_KEYS.AUDIO_QUALITY) || DEFAULT_SETTINGS.audioQuality;
      const lyricsProvider = localStorage.getItem(STORAGE_KEYS.LYRICS_PROVIDER) || DEFAULT_SETTINGS.lyricsProvider;
      const karaokeHighlight = localStorage.getItem(STORAGE_KEYS.LYRICS_WORD_BY_WORD) !== null
        ? localStorage.getItem(STORAGE_KEYS.LYRICS_WORD_BY_WORD) === "true"
        : DEFAULT_SETTINGS.karaokeHighlight;
      let lyricsFontSize = localStorage.getItem(STORAGE_KEYS.LYRICS_FONT_SIZE);
      const savedScale = localStorage.getItem("rhythmbox_lyrics_scale");
      if (!lyricsFontSize && savedScale) {
        lyricsFontSize = SCALE_TO_FONT_SIZE(savedScale);
      } else if (!lyricsFontSize) {
        lyricsFontSize = DEFAULT_SETTINGS.lyricsFontSize;
      }
      const lyricsScale = savedScale ? parseFloat(savedScale) : (FONT_SIZE_TO_SCALE[lyricsFontSize] || 1.0);
      const lyricsAlignment = normalizeLyricsAlignment(
        localStorage.getItem(STORAGE_KEYS.LYRICS_ALIGNMENT) || DEFAULT_SETTINGS.lyricsAlignment
      );
      const keepScreenAwakeLyrics = localStorage.getItem(STORAGE_KEYS.KEEP_SCREEN_AWAKE_LYRICS) !== null
        ? localStorage.getItem(STORAGE_KEYS.KEEP_SCREEN_AWAKE_LYRICS) === "true"
        : DEFAULT_SETTINGS.keepScreenAwakeLyrics;
      const savedOutputDevice = localStorage.getItem(STORAGE_KEYS.AUDIO_OUTPUT_DEVICE_ID);
      const audioOutputDeviceId =
        savedOutputDevice && savedOutputDevice.trim()
          ? savedOutputDevice.trim()
          : DEFAULT_SETTINGS.audioOutputDeviceId;

      const bgVisualizer = normalizeBgVisualizer(
        localStorage.getItem(STORAGE_KEYS.BG_VISUALIZER) || DEFAULT_SETTINGS.bgVisualizer
      );
      const progressBarStyle = normalizeProgressBarStyle(
        localStorage.getItem(STORAGE_KEYS.PROGRESS_BAR_STYLE) || DEFAULT_SETTINGS.progressBarStyle
      );
      const autoplay = localStorage.getItem(STORAGE_KEYS.AUTOPLAY) !== null
        ? localStorage.getItem(STORAGE_KEYS.AUTOPLAY) === "true"
        : DEFAULT_SETTINGS.autoplay;
      const rawCrossfade = localStorage.getItem(STORAGE_KEYS.CROSSFADE_DURATION);
      const legacyCrossfade = localStorage.getItem("rhythmbox_crossfade") === "true";
      const crossfadeDuration =
        rawCrossfade !== null
          ? normalizeCrossfadeDuration(rawCrossfade)
          : legacyCrossfade
          ? 2
          : DEFAULT_SETTINGS.crossfadeDuration;
      const volumeNormalization = localStorage.getItem(STORAGE_KEYS.VOLUME_NORMALIZATION) !== null
        ? localStorage.getItem(STORAGE_KEYS.VOLUME_NORMALIZATION) === "true"
        : DEFAULT_SETTINGS.volumeNormalization;
      const queuePersistence = localStorage.getItem(STORAGE_KEYS.QUEUE_PERSISTENCE) !== null
        ? localStorage.getItem(STORAGE_KEYS.QUEUE_PERSISTENCE) === "true"
        : DEFAULT_SETTINGS.queuePersistence;

      const eqEnabled = localStorage.getItem(STORAGE_KEYS.EQ_ENABLED) !== null
        ? localStorage.getItem(STORAGE_KEYS.EQ_ENABLED) === "true"
        : DEFAULT_SETTINGS.eqEnabled;
      const rawEqBands = localStorage.getItem(STORAGE_KEYS.EQ_BANDS);
      let parsedBands = DEFAULT_SETTINGS.eqBands;
      if (rawEqBands) {
        try {
          parsedBands = normalizeEqBands(JSON.parse(rawEqBands));
        } catch {
          parsedBands = [...DEFAULT_SETTINGS.eqBands];
        }
      }
      const savedPreset = localStorage.getItem(STORAGE_KEYS.EQ_PRESET);
      const eqPreset = savedPreset || matchEqPreset(parsedBands);
      const theme = normalizeTheme(localStorage.getItem(STORAGE_KEYS.THEME));
      const surfaceStyle = normalizeSurfaceStyle(localStorage.getItem(STORAGE_KEYS.SURFACE_STYLE));
      const glassIntensity = normalizeGlassIntensity(localStorage.getItem(STORAGE_KEYS.GLASS_INTENSITY));
      const glassQuality = normalizeGlassQuality(localStorage.getItem(STORAGE_KEYS.GLASS_QUALITY));
      const accentColor = normalizeAccentColor(localStorage.getItem(STORAGE_KEYS.ACCENT_COLOR));

      return {
        audioQuality,
        lyricsProvider,
        karaokeHighlight,
        lyricsFontSize,
        lyricsScale,
        lyricsAlignment,
        keepScreenAwakeLyrics,
        audioOutputDeviceId,
        bgVisualizer,
        progressBarStyle,
        autoplay,
        crossfadeDuration,
        volumeNormalization,
        queuePersistence,
        eqEnabled,
        eqPreset,
        eqBands: parsedBands,
        theme,
        surfaceStyle,
        glassIntensity,
        glassQuality,
        accentColor,
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  /**
   * Update a specific setting and notify listeners
   */
  setSetting(key, value) {
    try {
      switch (key) {
        case "audioQuality":
          localStorage.setItem(STORAGE_KEYS.AUDIO_QUALITY, String(value));
          break;
        case "lyricsProvider":
          localStorage.setItem(STORAGE_KEYS.LYRICS_PROVIDER, String(value));
          break;
        case "karaokeHighlight":
          localStorage.setItem(STORAGE_KEYS.LYRICS_WORD_BY_WORD, String(Boolean(value)));
          break;
        case "lyricsFontSize": {
          localStorage.setItem(STORAGE_KEYS.LYRICS_FONT_SIZE, String(value));
          const scale = FONT_SIZE_TO_SCALE[value] || 1.0;
          localStorage.setItem("rhythmbox_lyrics_scale", String(scale));
          break;
        }
        case "lyricsScale": {
          const num = Math.max(0.75, Math.min(1.6, parseFloat(value) || 1.0));
          localStorage.setItem("rhythmbox_lyrics_scale", String(num));
          localStorage.setItem(STORAGE_KEYS.LYRICS_FONT_SIZE, SCALE_TO_FONT_SIZE(num));
          break;
        }
        case "lyricsAlignment":
          localStorage.setItem(
            STORAGE_KEYS.LYRICS_ALIGNMENT,
            normalizeLyricsAlignment(value)
          );
          break;
        case "keepScreenAwakeLyrics":
          localStorage.setItem(STORAGE_KEYS.KEEP_SCREEN_AWAKE_LYRICS, String(Boolean(value)));
          break;
        case "audioOutputDeviceId": {
          const normalized = typeof value === "string" && value.trim() ? value.trim() : "default";
          localStorage.setItem(STORAGE_KEYS.AUDIO_OUTPUT_DEVICE_ID, normalized);
          break;
        }
        case "bgVisualizer":
          localStorage.setItem(STORAGE_KEYS.BG_VISUALIZER, normalizeBgVisualizer(value));
          break;
        case "progressBarStyle":
          localStorage.setItem(
            STORAGE_KEYS.PROGRESS_BAR_STYLE,
            normalizeProgressBarStyle(value)
          );
          break;
        case "autoplay":
          localStorage.setItem(STORAGE_KEYS.AUTOPLAY, String(Boolean(value)));
          break;
        case "crossfadeDuration": {
          const dur = normalizeCrossfadeDuration(value);
          localStorage.setItem(STORAGE_KEYS.CROSSFADE_DURATION, String(dur));
          localStorage.setItem("rhythmbox_crossfade", String(dur > 0));
          break;
        }
        case "volumeNormalization":
          localStorage.setItem(STORAGE_KEYS.VOLUME_NORMALIZATION, String(Boolean(value)));
          break;
        case "queuePersistence":
          localStorage.setItem(STORAGE_KEYS.QUEUE_PERSISTENCE, String(Boolean(value)));
          break;
        case "eqEnabled":
          localStorage.setItem(STORAGE_KEYS.EQ_ENABLED, String(Boolean(value)));
          break;
        case "eqPreset": {
          const presetId = String(value || "flat");
          localStorage.setItem(STORAGE_KEYS.EQ_PRESET, presetId);
          if (presetId !== "custom") {
            const presetBands = getPresetGains(presetId);
            localStorage.setItem(STORAGE_KEYS.EQ_BANDS, JSON.stringify(presetBands));
          }
          break;
        }
        case "eqBands": {
          const normalized = normalizeEqBands(value);
          localStorage.setItem(STORAGE_KEYS.EQ_BANDS, JSON.stringify(normalized));
          localStorage.setItem(STORAGE_KEYS.EQ_PRESET, matchEqPreset(normalized));
          break;
        }
        case "theme":
          localStorage.setItem(STORAGE_KEYS.THEME, normalizeTheme(value));
          break;
        case "surfaceStyle":
          localStorage.setItem(STORAGE_KEYS.SURFACE_STYLE, normalizeSurfaceStyle(value));
          break;
        case "glassIntensity":
          localStorage.setItem(STORAGE_KEYS.GLASS_INTENSITY, normalizeGlassIntensity(value));
          break;
        case "glassQuality":
          localStorage.setItem(STORAGE_KEYS.GLASS_QUALITY, normalizeGlassQuality(value));
          break;
        case "accentColor":
          localStorage.setItem(STORAGE_KEYS.ACCENT_COLOR, normalizeAccentColor(value));
          break;
        default:
          break;
      }
    } catch (err) {
      console.warn("[SettingsManager] Failed to persist setting:", err);
    }

    const updated = this.getSettings();
    this.notifySubscribers(updated);
    return updated;
  }

  /**
   * Subscribe to settings changes
   */
  subscribe(callback) {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  }

  notifySubscribers(settings) {
    for (const sub of this.subscribers) {
      try {
        sub(settings);
      } catch (e) {
        console.error("[SettingsManager] Subscriber error:", e);
      }
    }
  }

  /**
   * Generate and trigger download of JSON backup file
   */
  exportBackup() {
    try {
      const getParsed = (key, fallback = []) => {
        try {
          const item = localStorage.getItem(key);
          return item ? JSON.parse(item) : fallback;
        } catch {
          return fallback;
        }
      };

      const backupData = {
        app: "RhythmBox",
        version: "2.0",
        exportedAt: new Date().toISOString(),
        playlists: getParsed("rhythmbox_playlists", []),
        favorites: getParsed("rhythmbox_favorites", []),
        history: getParsed("rhythmbox_history", []),
        searchHistory: getParsed("rhythmbox_search_history", []),
        settings: this.getSettings(),
      };

      const jsonStr = JSON.stringify(backupData, null, 2);
      const blob = new Blob([jsonStr], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const dateStr = new Date().toISOString().split("T")[0];

      const a = document.createElement("a");
      a.href = url;
      a.download = `rhythmbox_backup_${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      return { success: true, timestamp: backupData.exportedAt };
    } catch (err) {
      console.error("[SettingsManager] Export backup failed:", err);
      throw new Error("Could not export backup: " + err.message);
    }
  }

  /**
   * Import and restore data from a backup JSON string or object
   */
  importBackup(rawContent, options = { merge: true }) {
    try {
      let data;
      if (typeof rawContent === "string") {
        data = JSON.parse(rawContent);
      } else {
        data = rawContent;
      }

      if (!data || typeof data !== "object") {
        throw new Error("Invalid backup format: Not a JSON object");
      }

      const getParsed = (key, fallback = []) => {
        try {
          const item = localStorage.getItem(key);
          return item ? JSON.parse(item) : fallback;
        } catch {
          return fallback;
        }
      };

      // 1. Playlists
      if (Array.isArray(data.playlists)) {
        if (options.merge) {
          const current = getParsed("rhythmbox_playlists", []);
          const existingIds = new Set(current.map((p) => p.id));
          const newOnes = data.playlists.filter((p) => !existingIds.has(p.id));
          localStorage.setItem("rhythmbox_playlists", JSON.stringify([...current, ...newOnes]));
        } else {
          localStorage.setItem("rhythmbox_playlists", JSON.stringify(data.playlists));
        }
      }

      // 2. Favorites
      if (Array.isArray(data.favorites)) {
        if (options.merge) {
          const current = getParsed("rhythmbox_favorites", []);
          const existingIds = new Set(current.map((f) => f.id));
          const newOnes = data.favorites.filter((f) => !existingIds.has(f.id));
          localStorage.setItem("rhythmbox_favorites", JSON.stringify([...current, ...newOnes]));
        } else {
          localStorage.setItem("rhythmbox_favorites", JSON.stringify(data.favorites));
        }
      }

      // 3. History
      if (Array.isArray(data.history)) {
        if (options.merge) {
          const current = getParsed("rhythmbox_history", []);
          const existingIds = new Set(current.map((h) => h.id));
          const newOnes = data.history.filter((h) => !existingIds.has(h.id));
          localStorage.setItem("rhythmbox_history", JSON.stringify([...newOnes, ...current].slice(0, 200)));
        } else {
          localStorage.setItem("rhythmbox_history", JSON.stringify(data.history.slice(0, 200)));
        }
      }

      // 4. Settings
      if (data.settings && typeof data.settings === "object") {
        Object.entries(data.settings).forEach(([k, v]) => {
          this.setSetting(k, v);
        });
      }

      return {
        success: true,
        playlistsCount: Array.isArray(data.playlists) ? data.playlists.length : 0,
        favoritesCount: Array.isArray(data.favorites) ? data.favorites.length : 0,
      };
    } catch (err) {
      console.error("[SettingsManager] Import backup failed:", err);
      throw new Error("Could not restore backup: " + err.message);
    }
  }

  /**
   * Calculate local storage and cache storage usage
   */
  async getStorageUsage() {
    let localBytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        const val = localStorage.getItem(key);
        if (key && val) {
          localBytes += (key.length + val.length) * 2; // UTF-16 approximate
        }
      }
    } catch {
      // Ignore
    }

    let quotaBytes = 5 * 1024 * 1024; // standard ~5MB local storage quota
    let cacheBytes = 0;

    if (navigator.storage && navigator.storage.estimate) {
      try {
        const estimate = await navigator.storage.estimate();
        if (estimate.usage) cacheBytes = estimate.usage;
        if (estimate.quota) quotaBytes = estimate.quota;
      } catch {
        // Ignore
      }
    }

    const formatBytes = (bytes) => {
      if (bytes < 1024) return bytes + " B";
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
      return (bytes / (1024 * 1024)).toFixed(2) + " MB";
    };

    return {
      localStorageBytes: localBytes,
      localStorageFormatted: formatBytes(localBytes),
      cacheBytes,
      cacheFormatted: formatBytes(cacheBytes),
      totalFormatted: formatBytes(localBytes + cacheBytes),
    };
  }

  /**
   * Clear cached lyrics and non-essential caches while preserving user playlists and favorites
   */
  async clearCache() {
    try {
      // 1. Clear lyrics cache in localStorage
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith("rhythmbox_lyrics_") || k === "rhythmbox_lyrics_index")) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));

      // 2. Clear service worker runtime caches if supported
      if (typeof caches !== "undefined") {
        const cacheKeys = await caches.keys();
        await Promise.all(
          cacheKeys
            .filter((name) => !name.includes("precache") && !name.startsWith("rhythmbox-offline-")) // Keep app shell & user offline downloads safe
            .map((name) => caches.delete(name))
        );
      }

      return { success: true };
    } catch (err) {
      console.warn("[SettingsManager] Clear cache error:", err);
      return { success: false, error: err.message };
    }
  }
}

export const settingsManager = new SettingsManager();
export default settingsManager;
