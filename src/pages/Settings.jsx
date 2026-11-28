import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { m, AnimatePresence } from "framer-motion";
import {
  FiSliders,
  FiMoon,
  FiType,
  FiHardDrive,
  FiCommand,
  FiInfo,
  FiCheck,
  FiVolume2,
  FiRadio,
  FiClock,
  FiDownload,
  FiUpload,
  FiTrash2,
  FiRefreshCw,
  FiList,
  FiChevronRight,
} from "react-icons/fi";
import { settingsManager } from "../services/settingsManager";
import { sleepTimer } from "../services/sleepTimer";
import offlineDownloads from "../services/offlineDownloads";
import { useToast } from "../context/ToastContext";
import { AVAILABLE_PROVIDERS } from "../services/lyricsProviders";
import { AUDIO_QUALITIES } from "../utils/songUtils";
import { usePlayerDispatch } from "../context/PlayerContext";
import EqualizerPanel from "../components/EqualizerPanel";

const Settings = () => {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { setIsShortcutsOpen } = usePlayerDispatch();
  const fileInputRef = useRef(null);

  // Settings & Timer State
  const [settings, setSettings] = useState(() => settingsManager.getSettings());
  const [timerState, setTimerState] = useState(() => sleepTimer.getState());
  const [downloadSnapshot, setDownloadSnapshot] = useState(() => offlineDownloads.getSnapshot());
  const [customTimerMinutes, setCustomTimerMinutes] = useState("");

  // Storage & System State
  const [storageUsage, setStorageUsage] = useState({
    localStorageFormatted: "Calculating...",
    cacheFormatted: "Calculating...",
    totalFormatted: "Calculating...",
  });
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [activeCategory, setActiveCategory] = useState("audio");
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const unsubSettings = settingsManager.subscribe((newSettings) => {
      setSettings(newSettings);
    });

    const unsubTimer = sleepTimer.subscribe((newTimerState) => {
      setTimerState(newTimerState);
    });

    const unsubDownloads = offlineDownloads.subscribe(setDownloadSnapshot);

    const refreshStorage = async () => {
      const usage = await settingsManager.getStorageUsage();
      setStorageUsage(usage);
    };
    refreshStorage();

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      unsubSettings();
      unsubTimer();
      unsubDownloads();
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleSettingChange = (key, value) => {
    settingsManager.setSetting(key, value);
    let message = "Setting updated successfully";
    if (key === "audioQuality") {
      const q = AUDIO_QUALITIES.find((item) => item.id === value);
      message = `Audio quality set to ${q ? q.label : value}`;
    } else if (key === "lyricsFontSize") {
      message = `Lyrics text size set to ${value}`;
    } else if (key === "bgVisualizer") {
      message = value === "minimal-dark" ? "Minimal dark background active" : "Apple Music fluid mesh active";
    } else if (key === "volumeNormalization") {
      message = value ? "Volume normalization enabled" : "Volume normalization disabled";
    } else if (key === "autoplay") {
      message = value ? "Autoplay enabled" : "Autoplay disabled";
    } else if (key === "queuePersistence") {
      message = value ? "Queue persistence enabled" : "Queue persistence disabled";
    } else if (key === "karaokeHighlight") {
      message = value ? "Karaoke highlighting enabled" : "Karaoke highlighting disabled";
    } else if (key === "lyricsProvider") {
      message = `Lyrics provider set to ${value}`;
    }
    addToast(message, "success");
  };

  // Sleep Timer Handlers
  const handleStartTimer = (mins) => {
    sleepTimer.startTimer(mins);
    addToast(`Sleep timer set: stopping in ${mins} minute${mins > 1 ? "s" : ""}`, "info");
  };

  const handleStartEndOfSongTimer = () => {
    sleepTimer.startEndOfSongTimer();
    addToast("Sleep timer set: stopping at end of current track", "info");
  };

  const handleCancelTimer = () => {
    sleepTimer.cancelTimer();
    addToast("Sleep timer cancelled", "info");
  };

  const handleCustomTimerSubmit = (e) => {
    e.preventDefault();
    const mins = parseInt(customTimerMinutes, 10);
    if (!isNaN(mins) && mins > 0) {
      handleStartTimer(mins);
      setCustomTimerMinutes("");
    }
  };

  // Backup & Storage Handlers
  const handleExportBackup = () => {
    try {
      settingsManager.exportBackup();
      addToast("Backup downloaded successfully", "success");
    } catch (err) {
      addToast(`Export failed: ${err.message}`, "error");
    }
  };

  const handleImportClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result;
        const res = settingsManager.importBackup(text, { merge: true });
        addToast(`Restored ${res.playlistsCount} playlists and ${res.favoritesCount} favorites`, "success");
        settingsManager.getStorageUsage().then(setStorageUsage);
      } catch (err) {
        addToast(`Import failed: ${err.message}`, "error");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleClearCache = async () => {
    setIsClearingCache(true);
    const res = await settingsManager.clearCache();
    setIsClearingCache(false);
    if (res.success) {
      addToast("Cache cleared successfully", "success");
      const usage = await settingsManager.getStorageUsage();
      setStorageUsage(usage);
    } else {
      addToast(`Cache clear failed: ${res.error || "Unknown error"}`, "error");
    }
  };

  const categories = [
    {
      id: "audio",
      label: "Audio & Quality",
      description: "Bitrates, volume & playback",
      icon: FiSliders,
    },
    {
      id: "timer",
      label: "Sleep Timer",
      description: "Auto-off countdown & fade",
      icon: FiMoon,
      badge: timerState.isActive ? timerState.formattedTime : null,
    },
    {
      id: "lyrics",
      label: "Lyrics & Display",
      description: "Text scaling, providers & visuals",
      icon: FiType,
    },
    {
      id: "data",
      label: "Data & Storage",
      description: "Backups, restore & cache",
      icon: FiHardDrive,
    },
    {
      id: "shortcuts",
      label: "Keyboard Shortcuts",
      description: "Desktop hotkeys & controls",
      icon: FiCommand,
      desktopOnly: true,
    },
    {
      id: "about",
      label: "About RhythmBox",
      description: "Version, status & platform",
      icon: FiInfo,
    },
  ];

  return (
    <div className="min-h-full pb-36 md:pb-28 px-4 md:px-8 py-6 max-w-6xl mx-auto space-y-6 select-none">
      {/* Hidden file input for import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Header */}
      <div className="border-b border-white/5 pb-4">
        <h1 className="text-2xl md:text-3xl font-display font-bold text-white tracking-tight">
          Settings
        </h1>
        <p className="text-gray-400 text-xs md:text-sm mt-0.5">
          Configure streaming quality, sleep timer, lyrics, and library data.
        </p>

        {/* Mobile Horizontal Category Chips (< md) */}
        <div className="flex md:hidden items-center gap-2 overflow-x-auto no-scrollbar pt-3">
          {categories
            .filter((c) => !c.desktopOnly)
            .map((cat) => {
              const isSelected = activeCategory === cat.id;
              const Icon = cat.icon;
              return (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    isSelected
                      ? "bg-primary text-black shadow-md shadow-primary/20"
                      : "bg-surface/60 border border-white/5 text-gray-400 hover:text-white"
                  }`}
                >
                  <Icon size={13} />
                  <span>{cat.label}</span>
                  {cat.badge && (
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                  )}
                </button>
              );
            })}
        </div>
      </div>

      {/* Master-Detail Split Pane Container */}
      <div className="flex flex-col md:flex-row gap-6 md:gap-8 items-start">
        {/* Left Sub-Navigation Rail (Desktop Only) */}
        <aside className="hidden md:flex flex-col w-64 flex-shrink-0 space-y-1.5 sticky top-20">
          {categories.map((cat) => {
            const isSelected = activeCategory === cat.id;
            const Icon = cat.icon;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`w-full flex items-center justify-between p-3 rounded-2xl text-left transition-all duration-200 cursor-pointer relative group ${
                  isSelected
                    ? "bg-primary/10 text-white border border-primary/30 shadow-md shadow-primary/5"
                    : "hover:bg-white/[0.03] text-gray-400 hover:text-white border border-transparent"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`p-2 rounded-xl transition-colors ${
                      isSelected
                        ? "bg-primary text-black"
                        : "bg-white/5 text-gray-400 group-hover:text-white"
                    }`}
                  >
                    <Icon size={16} />
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-semibold truncate ${
                        isSelected ? "text-primary" : "text-white"
                      }`}
                    >
                      {cat.label}
                    </div>
                    <div className="text-[11px] text-gray-400 truncate">
                      {cat.description}
                    </div>
                  </div>
                </div>

                {cat.badge && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/20 text-primary border border-primary/30 animate-pulse">
                    {cat.badge}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Right Detail Content Pane */}
        <main className="flex-1 min-w-0 w-full">
          <AnimatePresence mode="wait">
            {/* 1. Audio & Streaming Quality */}
            {activeCategory === "audio" && (
              <m.div
                key="audio"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="bg-surface/40 backdrop-blur-xl border border-white/5 rounded-3xl p-5 md:p-8 space-y-6 shadow-xl"
              >
                <div className="flex items-center gap-3 border-b border-white/5 pb-4">
                  <div className="p-2.5 rounded-2xl bg-primary/10 text-primary">
                    <FiSliders size={22} />
                  </div>
                  <div>
                    <h2 className="text-lg md:text-xl font-bold text-white">
                      Audio & Streaming Quality
                    </h2>
                    <p className="text-xs text-gray-400">
                      Select CDN stream bitrate and audio processing settings.
                    </p>
                  </div>
                </div>

                {/* Bitrate Selector Cards */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                    Streaming Fidelity
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {AUDIO_QUALITIES.map((q) => {
                      const isSelected = settings.audioQuality === q.id;
                      return (
                        <div
                          key={q.id}
                          onClick={() => handleSettingChange("audioQuality", q.id)}
                          className={`p-4 rounded-2xl border transition-all cursor-pointer relative ${
                            isSelected
                              ? "bg-primary/10 border-primary/60 text-white shadow-lg shadow-primary/5"
                              : "bg-white/[0.02] border-white/5 hover:border-white/10 hover:bg-white/[0.04] text-gray-400"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-sm text-white">
                              {q.label}
                            </span>
                            {isSelected && (
                              <span className="w-5 h-5 rounded-full bg-primary text-black flex items-center justify-center">
                                <FiCheck size={12} strokeWidth={3} />
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-400 mt-1">{q.description}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 5-Band Web Audio Equalizer */}
                <div className="space-y-2 border-t border-white/5 pt-5">
                  <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                    Sound Equalizer
                  </label>
                  <EqualizerPanel />
                </div>

                {/* Secondary Toggles */}
                <div className="divide-y divide-white/5 border-t border-white/5 pt-2">
                  {/* Volume Normalization */}
                  <div className="flex items-center justify-between py-4">
                    <div className="pr-4">
                      <div className="text-sm font-semibold text-white flex items-center gap-2">
                        <FiVolume2 size={16} className="text-primary" />
                        Volume Normalization
                      </div>
                      <p className="text-xs text-gray-400 mt-0.5">
                        Equalizes perceived volume level across different albums and mixes.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.volumeNormalization}
                      onClick={() =>
                        handleSettingChange(
                          "volumeNormalization",
                          !settings.volumeNormalization
                        )
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        settings.volumeNormalization ? "bg-primary" : "bg-white/10"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          settings.volumeNormalization ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  {/* Autoplay Recommended */}
                  <div className="flex items-center justify-between py-4">
                    <div className="pr-4">
                      <div className="text-sm font-semibold text-white flex items-center gap-2">
                        <FiRadio size={16} className="text-primary" />
                        Autoplay Similar Tracks
                      </div>
                      <p className="text-xs text-gray-400 mt-0.5">
                        Keeps music streaming seamlessly when your current queue finishes.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.autoplay}
                      onClick={() => handleSettingChange("autoplay", !settings.autoplay)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        settings.autoplay ? "bg-primary" : "bg-white/10"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          settings.autoplay ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  {/* Queue Persistence */}
                  <div className="flex items-center justify-between py-4">
                    <div className="pr-4">
                      <div className="text-sm font-semibold text-white flex items-center gap-2">
                        <FiList size={16} className="text-primary" />
                        Remember Playback Queue
                      </div>
                      <p className="text-xs text-gray-400 mt-0.5">
                        Automatically saves and restores your queue across browser reloads.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.queuePersistence}
                      onClick={() =>
                        handleSettingChange("queuePersistence", !settings.queuePersistence)
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        settings.queuePersistence ? "bg-primary" : "bg-white/10"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          settings.queuePersistence ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </m.div>
            )}

            {/* 2. Sleep Timer */}
            {activeCategory === "timer" && (
              <m.div
                key="timer"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="bg-surface/40 backdrop-blur-xl border border-white/5 rounded-3xl p-5 md:p-8 space-y-6 shadow-xl"
              >
                <div className="flex items-center justify-between border-b border-white/5 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-indigo-500/10 text-indigo-400">
                      <FiMoon size={22} />
                    </div>
                    <div>
                      <h2 className="text-lg md:text-xl font-bold text-white">
                        Sleep Timer
                      </h2>
                      <p className="text-xs text-gray-400">
                        Automatically pauses playback with a gentle audio fade-out.
                      </p>
                    </div>
                  </div>

                  {timerState.isActive && (
                    <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/30 text-primary text-xs font-semibold animate-pulse">
                      <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                      Active: {timerState.formattedTime}
                    </span>
                  )}
                </div>

                {timerState.isActive ? (
                  <div className="p-5 rounded-2xl bg-white/[0.03] border border-primary/30 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <FiClock
                        size={26}
                        className="text-primary animate-spin"
                        style={{ animationDuration: "10s" }}
                      />
                      <div>
                        <div className="text-sm font-bold text-white">
                          {timerState.mode === "end-of-song"
                            ? "Stopping at end of current track"
                            : `Stopping in ${timerState.formattedTime}`}
                        </div>
                        <p className="text-xs text-gray-400 mt-0.5">
                          Volume will smoothly fade down over 5s before stopping.
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={handleCancelTimer}
                      className="px-5 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs font-semibold transition-colors cursor-pointer w-full sm:w-auto"
                    >
                      Cancel Timer
                    </button>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {/* Presets Grid */}
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                        Quick Duration Presets
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[15, 30, 45, 60].map((mins) => (
                          <button
                            key={mins}
                            onClick={() => handleStartTimer(mins)}
                            className="p-3.5 rounded-2xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/5 hover:border-white/10 text-center transition-all cursor-pointer group"
                          >
                            <div className="text-base font-bold text-white group-hover:text-primary transition-colors">
                              {mins}m
                            </div>
                            <div className="text-[11px] text-gray-400 mt-0.5">
                              {mins} Minutes
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* End of Track Mode */}
                    <button
                      onClick={handleStartEndOfSongTimer}
                      className="w-full p-4 rounded-2xl bg-white/[0.02] hover:bg-primary/10 border border-white/5 hover:border-primary/30 flex items-center justify-center gap-2.5 text-sm font-semibold text-gray-300 hover:text-primary transition-all cursor-pointer"
                    >
                      <FiMoon size={16} />
                      Stop at End of Current Song
                    </button>

                    {/* Custom Duration */}
                    <form
                      onSubmit={handleCustomTimerSubmit}
                      className="flex items-center gap-2 pt-1"
                    >
                      <input
                        type="number"
                        min="1"
                        max="480"
                        placeholder="Custom minutes (e.g. 25)"
                        value={customTimerMinutes}
                        onChange={(e) => setCustomTimerMinutes(e.target.value)}
                        className="flex-1 bg-white/[0.03] border border-white/10 rounded-2xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-primary/50 transition-colors"
                      />
                      <button
                        type="submit"
                        disabled={
                          !customTimerMinutes || parseInt(customTimerMinutes, 10) <= 0
                        }
                        className="px-6 py-3 rounded-2xl bg-primary text-black font-semibold text-sm hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                      >
                        Set Timer
                      </button>
                    </form>
                  </div>
                )}
              </m.div>
            )}

            {/* 3. Lyrics & Visual Display */}
            {activeCategory === "lyrics" && (
              <m.div
                key="lyrics"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="bg-surface/40 backdrop-blur-xl border border-white/5 rounded-3xl p-5 md:p-8 space-y-6 shadow-xl"
              >
                <div className="flex items-center gap-3 border-b border-white/5 pb-4">
                  <div className="p-2.5 rounded-2xl bg-cyan-500/10 text-cyan-400">
                    <FiType size={22} />
                  </div>
                  <div>
                    <h2 className="text-lg md:text-xl font-bold text-white">
                      Lyrics & Visual Display
                    </h2>
                    <p className="text-xs text-gray-400">
                      Configure typography scale, synced providers, and artwork styling.
                    </p>
                  </div>
                </div>

                <div className="space-y-5">
                  {/* Preferred Provider */}
                  <div>
                    <label
                      htmlFor="preferred-lyrics-provider"
                      className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2"
                    >
                      Default Lyrics Provider
                    </label>
                    <select
                      id="preferred-lyrics-provider"
                      value={settings.lyricsProvider}
                      onChange={(e) =>
                        handleSettingChange("lyricsProvider", e.target.value)
                      }
                      className="w-full bg-[#16161A] border border-white/10 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-primary/50 transition-colors cursor-pointer"
                    >
                      {AVAILABLE_PROVIDERS.map((p) => (
                        <option
                          key={p.id}
                          value={p.id}
                          className="bg-[#1F1F22] text-white"
                        >
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-gray-400 mt-1.5">
                      Auto mode cascades through secondary providers if lyrics are missing.
                    </p>
                  </div>

                  {/* Lyrics Text Size */}
                  <div className="border-t border-white/5 pt-4">
                    <div className="flex items-center justify-between mb-2.5">
                      <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                        Lyrics Text Size
                      </label>
                      <span className="text-xs font-bold text-primary px-2.5 py-0.5 rounded-full bg-primary/10 border border-primary/20">
                        {Math.round((settings.lyricsScale || 1.0) * 100)}%
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {[
                        { id: "compact", label: "Compact (85%)" },
                        { id: "normal", label: "Normal (100%)" },
                        { id: "large", label: "Large (125%)" },
                        { id: "extra-large", label: "Extra Large (150%)" },
                      ].map((s) => (
                        <button
                          key={s.id}
                          onClick={() => handleSettingChange("lyricsFontSize", s.id)}
                          className={`py-3 px-3 rounded-2xl text-xs font-semibold border transition-all cursor-pointer ${
                            settings.lyricsFontSize === s.id
                              ? "bg-primary/20 border-primary text-primary shadow-sm shadow-primary/10"
                              : "bg-white/[0.02] border-white/5 hover:bg-white/[0.05] text-gray-400"
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Progressive Karaoke Highlighting */}
                  <div className="flex items-center justify-between py-4 border-t border-white/5">
                    <div className="pr-4">
                      <div className="text-sm font-semibold text-white">
                        Word-by-Word Karaoke Highlighting
                      </div>
                      <p className="text-xs text-gray-400 mt-0.5">
                        Animates lyric lines with progressive syllable wipe transitions.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.karaokeHighlight}
                      onClick={() =>
                        handleSettingChange(
                          "karaokeHighlight",
                          !settings.karaokeHighlight
                        )
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        settings.karaokeHighlight ? "bg-primary" : "bg-white/10"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          settings.karaokeHighlight ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  {/* Background Style */}
                  <div className="border-t border-white/5 pt-4">
                    <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider block mb-2.5">
                      Player Background Style
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div
                        onClick={() => handleSettingChange("bgVisualizer", "apple-music")}
                        className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                          settings.bgVisualizer === "apple-music"
                            ? "bg-primary/10 border-primary/50 text-white shadow-md shadow-primary/5"
                            : "bg-white/[0.02] border-white/5 hover:bg-white/[0.04] text-gray-400"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sm text-white">
                            Apple Music Fluid Mesh
                          </span>
                          {settings.bgVisualizer === "apple-music" && (
                            <FiCheck size={16} className="text-primary" />
                          )}
                        </div>
                        <p className="text-xs text-gray-400 mt-1">
                          Dynamic multi-orb fluid gradient animated by album artwork.
                        </p>
                      </div>

                      <div
                        onClick={() => handleSettingChange("bgVisualizer", "minimal-dark")}
                        className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                          settings.bgVisualizer === "minimal-dark"
                            ? "bg-primary/10 border-primary/50 text-white shadow-md shadow-primary/5"
                            : "bg-white/[0.02] border-white/5 hover:bg-white/[0.04] text-gray-400"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sm text-white">
                            Minimal Dark Glass
                          </span>
                          {settings.bgVisualizer === "minimal-dark" && (
                            <FiCheck size={16} className="text-primary" />
                          )}
                        </div>
                        <p className="text-xs text-gray-400 mt-1">
                          Subtle dark backdrop. Maximum battery saving and zero GPU overhead.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </m.div>
            )}

            {/* 4. Data Management & Storage */}
            {activeCategory === "data" && (
              <m.div
                key="data"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="bg-surface/40 backdrop-blur-xl border border-white/5 rounded-3xl p-5 md:p-8 space-y-6 shadow-xl"
              >
                <div className="flex items-center gap-3 border-b border-white/5 pb-4">
                  <div className="p-2.5 rounded-2xl bg-emerald-500/10 text-emerald-400">
                    <FiHardDrive size={22} />
                  </div>
                  <div>
                    <h2 className="text-lg md:text-xl font-bold text-white">
                      Data Management & Storage
                    </h2>
                    <p className="text-xs text-gray-400">
                      Export and restore your personal music library and manage disk space.
                    </p>
                  </div>
                </div>

                {/* Storage Meter */}
                <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-gray-400">
                    <span>
                      Local Data:{" "}
                      <strong className="text-white">
                        {storageUsage.localStorageFormatted}
                      </strong>
                    </span>
                    <span>
                      Total Cached:{" "}
                      <strong className="text-white">
                        {storageUsage.totalFormatted}
                      </strong>
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-300"
                      style={{ width: "24%" }}
                    />
                  </div>
                </div>

                {/* Offline Downloads Shortcut Card */}
                <button
                  type="button"
                  onClick={() => navigate("/downloads")}
                  className="w-full p-4 rounded-2xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/5 hover:border-primary/30 flex items-center justify-between transition-all cursor-pointer group"
                >
                  <div className="text-left">
                    <div className="text-sm font-semibold text-white group-hover:text-primary transition-colors">
                      Offline Downloads Manager
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {downloadSnapshot.count} track{downloadSnapshot.count === 1 ? "" : "s"} saved •{" "}
                      {offlineDownloads.formatBytes(downloadSnapshot.totalBytes)}
                    </p>
                  </div>
                  <FiChevronRight size={18} className="text-gray-400 group-hover:text-primary" />
                </button>

                {/* Backup Actions */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    onClick={handleExportBackup}
                    className="p-4 rounded-2xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/5 hover:border-white/10 flex items-center justify-center gap-2 text-sm font-semibold text-white transition-all cursor-pointer"
                  >
                    <FiDownload size={16} className="text-primary" />
                    Export Backup (.json)
                  </button>

                  <button
                    onClick={handleImportClick}
                    className="p-4 rounded-2xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/5 hover:border-white/10 flex items-center justify-center gap-2 text-sm font-semibold text-white transition-all cursor-pointer"
                  >
                    <FiUpload size={16} className="text-cyan-400" />
                    Restore Backup (.json)
                  </button>

                  <button
                    onClick={handleClearCache}
                    disabled={isClearingCache}
                    className="p-4 rounded-2xl bg-white/[0.02] hover:bg-red-500/10 border border-white/5 hover:border-red-500/20 flex items-center justify-center gap-2 text-sm font-semibold text-gray-300 hover:text-red-400 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <FiTrash2 size={16} />
                    {isClearingCache ? "Clearing..." : "Clear Cache"}
                  </button>
                </div>
              </m.div>
            )}

            {/* 5. Keyboard Shortcuts (Desktop Only) */}
            {activeCategory === "shortcuts" && (
              <m.div
                key="shortcuts"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="hidden md:block bg-surface/40 backdrop-blur-xl border border-white/5 rounded-3xl p-5 md:p-8 space-y-6 shadow-xl"
              >
                <div className="flex items-center justify-between gap-3 border-b border-white/5 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-400">
                      <FiCommand size={22} />
                    </div>
                    <div>
                      <h2 className="text-lg md:text-xl font-bold text-white">
                        Keyboard Shortcuts
                      </h2>
                      <p className="text-xs text-gray-400">
                        High-efficiency desktop hotkeys for instant playback control.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsShortcutsOpen(true)}
                    className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white transition-colors cursor-pointer shrink-0"
                  >
                    Open Overlay (?)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { key: "Space", desc: "Play / Pause" },
                    { key: "J / L", desc: "Seek backward / forward 5s" },
                    { key: "N / P", desc: "Next / Previous track" },
                    { key: "Arrow Up / Down", desc: "Volume up / down 10%" },
                    { key: "M", desc: "Mute / Unmute" },
                    { key: "F", desc: "Toggle Fullscreen player" },
                    { key: "Esc", desc: "Close overlay / Exit fullscreen" },
                    { key: "?", desc: "Toggle Keyboard Shortcuts modal" },
                  ].map((sc) => (
                    <div
                      key={sc.key}
                      className="flex items-center justify-between p-3.5 rounded-2xl bg-white/[0.02] border border-white/5 text-sm"
                    >
                      <span className="text-gray-300 font-medium">{sc.desc}</span>
                      <kbd className="px-3 py-1 bg-white/10 text-white rounded-xl font-mono text-xs font-semibold border border-white/10 shadow-sm">
                        {sc.key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </m.div>
            )}

            {/* 6. About RhythmBox */}
            {activeCategory === "about" && (
              <m.div
                key="about"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="bg-surface/40 backdrop-blur-xl border border-white/5 rounded-3xl p-5 md:p-8 space-y-6 shadow-xl"
              >
                <div className="flex items-center gap-3 border-b border-white/5 pb-4">
                  <div className="p-2.5 rounded-2xl bg-blue-500/10 text-blue-400">
                    <FiInfo size={22} />
                  </div>
                  <div>
                    <h2 className="text-lg md:text-xl font-bold text-white">
                      About RhythmBox
                    </h2>
                    <p className="text-xs text-gray-400">
                      Version 2.0 • Build branch upgrade/v2
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-white/5 text-xs text-gray-400 space-y-3">
                  <div className="flex items-center justify-between pt-3">
                    <span className="font-medium">Connection Status</span>
                    <span className="flex items-center gap-2 font-semibold text-white">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isOnline ? "bg-primary animate-pulse" : "bg-amber-400"
                        }`}
                      />
                      {isOnline ? "Online" : "Offline Mode"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-3">
                    <span className="font-medium">Audio Engine & Stack</span>
                    <span className="text-white font-medium">
                      React 19 • Vite 7 • Tailwind v4 • JioSaavn CDN
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-3">
                    <span className="font-medium">Application Cache</span>
                    <button
                      onClick={() => window.location.reload()}
                      className="flex items-center gap-1.5 text-primary hover:underline font-semibold cursor-pointer"
                    >
                      <FiRefreshCw size={13} />
                      Refresh Application
                    </button>
                  </div>
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
};

export default Settings;
