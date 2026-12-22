import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  settingsManager,
  BG_VISUALIZER_OPTIONS,
  PROGRESS_BAR_OPTIONS,
  LYRICS_ALIGNMENT_OPTIONS,
  normalizeBgVisualizer,
  normalizeProgressBarStyle,
  normalizeLyricsAlignment,
  normalizeCrossfadeDuration,
} from "./settingsManager";
import { sleepTimer } from "./sleepTimer";
import { offlineDownloads, buildDeviceFilename, sanitizeFilename } from "./offlineDownloads";
import { extractAudioUrl, normalizeSong } from "../utils/songUtils";

// Mock localStorage for Vitest node environment
const storageStore = new Map();
const mockStorage = {
  getItem: (key) => (storageStore.has(key) ? storageStore.get(key) : null),
  setItem: (key, val) => storageStore.set(key, String(val)),
  removeItem: (key) => storageStore.delete(key),
  clear: () => storageStore.clear(),
  key: (i) => Array.from(storageStore.keys())[i] ?? null,
  get length() {
    return storageStore.size;
  },
};
Object.defineProperty(globalThis, "localStorage", {
  value: mockStorage,
  writable: true,
});

describe("settingsManager", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("returns default settings when storage is empty", () => {
    const s = settingsManager.getSettings();
    expect(s.audioQuality).toBe("320kbps");
    expect(s.lyricsProvider).toBe("auto");
    expect(s.karaokeHighlight).toBe(true);
    expect(s.bgVisualizer).toBe("static-ambient");
    expect(s.autoplay).toBe(true);
  });

  it("updates individual setting and persists to localStorage", () => {
    settingsManager.setSetting("audioQuality", "160kbps");
    expect(localStorage.getItem("rhythmbox_audio_quality")).toBe("160kbps");
    const updated = settingsManager.getSettings();
    expect(updated.audioQuality).toBe("160kbps");
  });

  it("notifies subscribers when a setting changes", () => {
    const listener = vi.fn();
    const unsub = settingsManager.subscribe(listener);

    settingsManager.setSetting("bgVisualizer", "minimal-dark");
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({ bgVisualizer: "minimal-dark" })
    );

    unsub();
    settingsManager.setSetting("bgVisualizer", "apple-music");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("validates and persists experimental fullscreen background presets cleanly", () => {
    const ids = BG_VISUALIZER_OPTIONS.map((opt) => opt.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "artwork-wash",
        "micro-lava",
        "static-ambient",
        "apple-music",
        "minimal-dark",
      ])
    );

    settingsManager.setSetting("bgVisualizer", "artwork-wash");
    expect(settingsManager.getSettings().bgVisualizer).toBe("artwork-wash");

    settingsManager.setSetting("bgVisualizer", "micro-lava");
    expect(settingsManager.getSettings().bgVisualizer).toBe("micro-lava");

    settingsManager.setSetting("bgVisualizer", "static-ambient");
    expect(settingsManager.getSettings().bgVisualizer).toBe("static-ambient");

    expect(normalizeBgVisualizer("nonexistent-mode")).toBe("static-ambient");
    settingsManager.setSetting("bgVisualizer", "nonexistent-mode");
    expect(settingsManager.getSettings().bgVisualizer).toBe("static-ambient");
  });

  it("normalizes and persists crossfadeDuration and migrates legacy boolean flag", () => {
    expect(settingsManager.getSettings().crossfadeDuration).toBe(0);

    localStorage.setItem("rhythmbox_crossfade", "true");
    expect(settingsManager.getSettings().crossfadeDuration).toBe(2);

    settingsManager.setSetting("crossfadeDuration", 4);
    expect(settingsManager.getSettings().crossfadeDuration).toBe(4);
    expect(localStorage.getItem("rhythmbox_crossfade")).toBe("true");

    expect(normalizeCrossfadeDuration(12)).toBe(6);
    expect(normalizeCrossfadeDuration(-3)).toBe(0);

    settingsManager.setSetting("crossfadeDuration", 0);
    expect(settingsManager.getSettings().crossfadeDuration).toBe(0);
    expect(localStorage.getItem("rhythmbox_crossfade")).toBe("false");
  });

  it("safely imports and merges playlists and favorites from backup", () => {
    localStorage.setItem(
      "rhythmbox_playlists",
      JSON.stringify([{ id: "pl-1", title: "Original" }])
    );
    localStorage.setItem(
      "rhythmbox_favorites",
      JSON.stringify([{ id: "fav-1", title: "Song 1" }])
    );

    const backup = {
      app: "RhythmBox",
      version: "2.0",
      playlists: [
        { id: "pl-1", title: "Original Duplicate" },
        { id: "pl-2", title: "Imported" },
      ],
      favorites: [
        { id: "fav-2", title: "Song 2" },
      ],
      settings: {
        audioQuality: "96kbps",
      },
    };

    const res = settingsManager.importBackup(backup, { merge: true });
    expect(res.success).toBe(true);

    const mergedPlaylists = JSON.parse(localStorage.getItem("rhythmbox_playlists"));
    expect(mergedPlaylists).toHaveLength(2);
    expect(mergedPlaylists.map((p) => p.id)).toEqual(["pl-1", "pl-2"]);

    const mergedFavs = JSON.parse(localStorage.getItem("rhythmbox_favorites"));
    expect(mergedFavs).toHaveLength(2);

    expect(settingsManager.getSettings().audioQuality).toBe("96kbps");
  });

  it("persists equalizer enabled state, presets, and normalized bands", () => {
    const initial = settingsManager.getSettings();
    expect(initial.eqEnabled).toBe(false);
    expect(initial.eqPreset).toBe("flat");
    expect(initial.eqBands).toEqual([0, 0, 0, 0, 0]);

    settingsManager.setSetting("eqEnabled", true);
    settingsManager.setSetting("eqPreset", "bass-boost");
    let updated = settingsManager.getSettings();
    expect(updated.eqEnabled).toBe(true);
    expect(updated.eqPreset).toBe("bass-boost");
    expect(updated.eqBands).toEqual([6, 4.5, 0, -1, 1]);

    settingsManager.setSetting("eqBands", [15, -20, 2, 0, 1]);
    updated = settingsManager.getSettings();
    expect(updated.eqBands).toEqual([12, -12, 2, 0, 1]);
    expect(updated.eqPreset).toBe("custom");
  });

  it("persists theme, surface style, blur intensity, and accent color", () => {
    const defaults = settingsManager.getSettings();
    expect(defaults.theme).toBe("obsidian");
    expect(defaults.surfaceStyle).toBe("simple");
    expect(defaults.glassIntensity).toBe("balanced");
    expect(defaults.accentColor).toBe("emerald");

    settingsManager.setSetting("theme", "amoled");
    settingsManager.setSetting("surfaceStyle", "liquid");
    settingsManager.setSetting("glassIntensity", "deep");
    settingsManager.setSetting("glassQuality", "lite");
    settingsManager.setSetting("accentColor", "adaptive");

    const updated = settingsManager.getSettings();
    expect(updated.theme).toBe("amoled");
    expect(updated.surfaceStyle).toBe("liquid");
    expect(updated.glassIntensity).toBe("deep");
    expect(updated.glassQuality).toBe("lite");
    expect(localStorage.getItem("rhythmbox_glass_quality")).toBe("lite");
    expect(updated.accentColor).toBe("adaptive");

    settingsManager.setSetting("glassQuality", "invalid-tier");
    expect(settingsManager.getSettings().glassQuality).toBe("auto");
  });

  it("synchronizes lyricsFontSize with rhythmbox_lyrics_scale", () => {
    settingsManager.setSetting("lyricsFontSize", "large");
    expect(localStorage.getItem("rhythmbox_lyrics_scale")).toBe("1.25");
    const s = settingsManager.getSettings();
    expect(s.lyricsFontSize).toBe("large");
    expect(s.lyricsScale).toBe(1.25);

    settingsManager.setSetting("lyricsScale", 0.85);
    const s2 = settingsManager.getSettings();
    expect(s2.lyricsFontSize).toBe("compact");
    expect(s2.lyricsScale).toBe(0.85);
  });

  it("persists keepScreenAwakeLyrics and audioOutputDeviceId safely", () => {
    const defaults = settingsManager.getSettings();
    expect(defaults.keepScreenAwakeLyrics).toBe(true);
    expect(defaults.audioOutputDeviceId).toBe("default");

    settingsManager.setSetting("keepScreenAwakeLyrics", false);
    settingsManager.setSetting("audioOutputDeviceId", "usb-dac-01");

    const updated = settingsManager.getSettings();
    expect(updated.keepScreenAwakeLyrics).toBe(false);
    expect(localStorage.getItem("rhythmbox_keep_screen_awake_lyrics")).toBe("false");
    expect(updated.audioOutputDeviceId).toBe("usb-dac-01");
    expect(localStorage.getItem("rhythmbox_audio_output_device_id")).toBe("usb-dac-01");

    settingsManager.setSetting("audioOutputDeviceId", "   ");
    expect(settingsManager.getSettings().audioOutputDeviceId).toBe("default");
  });

  it("normalizes and persists progressBarStyle across reloads", () => {
    expect(PROGRESS_BAR_OPTIONS.map((o) => o.id)).toEqual([
      "m3-split",
      "m3-wavy",
      "glass-pill",
    ]);
    expect(settingsManager.getSettings().progressBarStyle).toBe("m3-split");

    settingsManager.setSetting("progressBarStyle", "m3-wavy");
    expect(settingsManager.getSettings().progressBarStyle).toBe("m3-wavy");
    expect(localStorage.getItem("rhythmbox_progress_bar_style")).toBe("m3-wavy");

    settingsManager.setSetting("progressBarStyle", "glass-pill");
    expect(settingsManager.getSettings().progressBarStyle).toBe("glass-pill");

    expect(normalizeProgressBarStyle("unknown-bar")).toBe("m3-split");
    settingsManager.setSetting("progressBarStyle", "unknown-bar");
    expect(settingsManager.getSettings().progressBarStyle).toBe("m3-split");
  });

  it("normalizes and persists lyricsAlignment across reloads", () => {
    expect(LYRICS_ALIGNMENT_OPTIONS.map((o) => o.id)).toEqual([
      "default",
      "left",
      "center",
    ]);
    expect(settingsManager.getSettings().lyricsAlignment).toBe("default");

    settingsManager.setSetting("lyricsAlignment", "left");
    expect(settingsManager.getSettings().lyricsAlignment).toBe("left");

    settingsManager.setSetting("lyricsAlignment", "center");
    expect(settingsManager.getSettings().lyricsAlignment).toBe("center");
    expect(localStorage.getItem("rhythmbox_lyrics_alignment")).toBe("center");

    expect(normalizeLyricsAlignment("justify")).toBe("default");
    settingsManager.setSetting("lyricsAlignment", "justify");
    expect(settingsManager.getSettings().lyricsAlignment).toBe("default");
  });
});

describe("songUtils audio quality extraction", () => {
  const mockSong = {
    downloadUrl: [
      { quality: "96kbps", url: "https://cdn.example.com/audio_96.mp4" },
      { quality: "160kbps", url: "https://cdn.example.com/audio_160.mp4" },
      { quality: "320kbps", url: "https://cdn.example.com/audio_320.mp4" },
    ],
  };

  it("selects 320kbps URL when requested", () => {
    const url = extractAudioUrl(mockSong, "320kbps");
    expect(url).toBe("https://cdn.example.com/audio_320.mp4");
  });

  it("selects 160kbps URL when requested", () => {
    const url = extractAudioUrl(mockSong, "160kbps");
    expect(url).toBe("https://cdn.example.com/audio_160.mp4");
  });

  it("selects 96kbps URL when requested", () => {
    const url = extractAudioUrl(mockSong, "96kbps");
    expect(url).toBe("https://cdn.example.com/audio_96.mp4");
  });

  it("falls back safely to highest quality if exact requested quality not found", () => {
    const songOnlyHiFi = {
      downloadUrl: [
        { quality: "320kbps", url: "https://cdn.example.com/audio_320.mp4" },
      ],
    };
    const url = extractAudioUrl(songOnlyHiFi, "96kbps");
    expect(url).toBe("https://cdn.example.com/audio_320.mp4");
  });

  it("rejects jiosaavn webpage links", () => {
    const songWithWebpage = {
      downloadUrl: [
        { quality: "320kbps", url: "https://www.jiosaavn.com/song/track/123" },
      ],
      url: "https://www.jiosaavn.com/song/track/123",
      audioUrl: "https://cdn.example.com/real_audio.mp4",
    };
    const url = extractAudioUrl(songWithWebpage, "320kbps");
    expect(url).toBe("https://cdn.example.com/real_audio.mp4");
  });
});

describe("sleepTimer", () => {
  it("formats remaining seconds into MM:SS", () => {
    expect(sleepTimer.formatTime(0)).toBe("00:00");
    expect(sleepTimer.formatTime(65)).toBe("01:05");
    expect(sleepTimer.formatTime(3600)).toBe("60:00");
  });

  it("starts and cancels timer properly", () => {
    sleepTimer.startTimer(15);
    const state = sleepTimer.getState();
    expect(state.isActive).toBe(true);
    expect(state.mode).toBe("duration");
    expect(state.totalSeconds).toBe(900);

    sleepTimer.cancelTimer();
    const cancelled = sleepTimer.getState();
    expect(cancelled.isActive).toBe(false);
    expect(cancelled.mode).toBe(null);
  });
});

describe("normalizeSong metadata preservation", () => {
  it("preserves artistId and albumId from raw API objects", () => {
    const raw = {
      id: "song_99",
      name: "Test Track",
      duration: 215,
      album: { id: "alb_42", name: "Test Album" },
      artists: {
        primary: [{ id: "art_77", name: "Arijit Singh" }],
      },
      downloadUrl: [{ quality: "320kbps", url: "https://cdn.example.com/99.mp4" }],
    };

    const norm = normalizeSong(raw);
    expect(norm.id).toBe("song_99");
    expect(norm.artist).toBe("Arijit Singh");
    expect(norm.artistId).toBe("art_77");
    expect(norm.album).toBe("Test Album");
    expect(norm.albumId).toBe("alb_42");
    expect(norm.url).toBe("https://cdn.example.com/99.mp4");
  });
});

describe("offlineDownloads service", () => {
  it("formats byte sizes cleanly", () => {
    expect(offlineDownloads.formatBytes(0)).toBe("0 B");
    expect(offlineDownloads.formatBytes(512)).toBe("512 B");
    expect(offlineDownloads.formatBytes(2048)).toBe("2.0 KB");
    expect(offlineDownloads.formatBytes(5 * 1024 * 1024)).toBe("5.00 MB");
  });

  it("reports idle download state for non-downloaded tracks", () => {
    const st = offlineDownloads.getDownloadState("non_existent_track");
    expect(st.status).toBe("idle");
    expect(st.progress).toBe(0);
    expect(offlineDownloads.isDownloaded("non_existent_track")).toBe(false);
  });

  it("exposes valid snapshot structure", () => {
    const snap = offlineDownloads.getSnapshot();
    expect(Array.isArray(snap.downloads)).toBe(true);
    expect(Array.isArray(snap.active)).toBe(true);
    expect(typeof snap.totalBytes).toBe("number");
    expect(typeof snap.count).toBe("number");
  });

  it("sanitizes and formats device export filenames properly", () => {
    expect(sanitizeFilename('Song: "Hit" / Live?')).toBe("Song Hit Live");
    expect(
      buildDeviceFilename({ title: "Tum Hi Ho &amp; More", artist: "Arijit Singh" })
    ).toBe("Tum Hi Ho & More - Arijit Singh.m4a");
    expect(
      buildDeviceFilename({ title: "Instrumental", artist: "Unknown Artist" })
    ).toBe("Instrumental.m4a");
  });

  it("publishes immutable downloaded ID snapshots on manifest updates", async () => {
    const idListener = vi.fn();
    const unsub = offlineDownloads.subscribeDownloadedIds(idListener);
    const before = offlineDownloads.getDownloadedIdsSnapshot();
    expect(before instanceof Set).toBe(true);

    offlineDownloads.downloadedMap.set("track-off-1", { id: "track-off-1", title: "Offline Song" });
    offlineDownloads._refreshIdSubscribers();

    const after = offlineDownloads.getDownloadedIdsSnapshot();
    expect(after).not.toBe(before);
    expect(after.has("track-off-1")).toBe(true);
    expect(idListener).toHaveBeenCalledTimes(1);

    await offlineDownloads.removeDownload("track-off-1");
    expect(offlineDownloads.getDownloadedIdsSnapshot().has("track-off-1")).toBe(false);
    unsub();
  });
});
