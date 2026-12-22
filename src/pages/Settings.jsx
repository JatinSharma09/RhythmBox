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
  FiChevronLeft,
  FiChevronRight,
} from "react-icons/fi";
import { settingsManager, BG_VISUALIZER_OPTIONS, PROGRESS_BAR_OPTIONS, LYRICS_ALIGNMENT_OPTIONS, CROSSFADE_OPTIONS } from "../services/settingsManager";
import { sleepTimer } from "../services/sleepTimer";
import offlineDownloads from "../services/offlineDownloads";
import { useToast } from "../context/ToastContext";
import { AVAILABLE_PROVIDERS } from "../services/lyricsProviders";
import { AUDIO_QUALITIES } from "../utils/songUtils";
import { getInteractiveProps } from "../utils/a11y";
import { EASE_OUT_BEZIER, EASE_DRAWER_BEZIER, EASE_EXIT_BEZIER } from "../utils/motion";
import {
  THEME_OPTIONS,
  SURFACE_STYLES,
  GLASS_INTENSITIES,
  GLASS_QUALITY_OPTIONS,
  ACCENT_OPTIONS,
  detectGlassTier,
} from "../utils/theme";
import { usePlayerDispatch } from "../context/PlayerContext";
import EqualizerPanel from "../components/EqualizerPanel";
import AudioOutputPicker from "../components/AudioOutputPicker";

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
  const [activeCategory, setActiveCategory] = useState("appearance");
  const [mobileSubPage, setMobileSubPage] = useState(null);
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
      const preset = BG_VISUALIZER_OPTIONS.find((opt) => opt.id === value);
      message = preset ? `${preset.label} active` : "Background mode updated";
    } else if (key === "volumeNormalization") {
      message = value ? "Volume normalization enabled" : "Volume normalization disabled";
    } else if (key === "autoplay") {
      message = value ? "Autoplay enabled" : "Autoplay disabled";
    } else if (key === "crossfadeDuration") {
      message = Number(value) > 0 ? `Gapless crossfade set to ${value}s` : "Crossfade turned off";
    } else if (key === "queuePersistence") {
      message = value ? "Queue persistence enabled" : "Queue persistence disabled";
    } else if (key === "karaokeHighlight") {
      message = value ? "Karaoke highlighting enabled" : "Karaoke highlighting disabled";
    } else if (key === "lyricsProvider") {
      message = `Lyrics provider set to ${value}`;
    } else if (key === "theme") {
      const t = THEME_OPTIONS.find((item) => item.id === value);
      message = `Theme set to ${t ? t.label : value}`;
    } else if (key === "surfaceStyle") {
      const s = SURFACE_STYLES.find((item) => item.id === value);
      message = `Surface set to ${s ? s.label : value}`;
    } else if (key === "glassIntensity") {
      const g = GLASS_INTENSITIES.find((item) => item.id === value);
      message = `Glass blur set to ${g ? g.label : value}`;
    } else if (key === "glassQuality") {
      const q = GLASS_QUALITY_OPTIONS.find((item) => item.id === value);
      message =
        value === "auto"
          ? `Glass quality set to Auto (${detectGlassTier()} tier)`
          : `Glass quality set to ${q ? q.label : value}`;
    } else if (key === "accentColor") {
      const a = ACCENT_OPTIONS.find((item) => item.id === value);
      message = `Accent set to ${a ? a.label : value}`;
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
      id: "appearance",
      label: "Appearance Studio",
      description: "Simple vs Liquid Glass, themes & accents",
      icon: FiType,
    },
    {
      id: "audio",
      label: "Audio & Equalizer",
      description: "Bitrates, 5-band EQ & normalization",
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

  const openMobileCategory = (categoryId) => {
    setActiveCategory(categoryId);
    setMobileSubPage(categoryId);
  };

  const activeCatMeta = categories.find((c) => c.id === activeCategory) || categories[0];
  const surfaceSummary = settings.surfaceStyle === "liquid" ? "Liquid Glass" : "Simple";
  const themeSummary = THEME_OPTIONS.find((t) => t.id === settings.theme)?.label || "Midnight Dark";

  const mobileGroups = [
    {
      title: "Personalization",
      rows: [
        {
          id: "appearance",
          label: "Appearance Studio",
          subtitle: `${surfaceSummary} • ${themeSummary}`,
          icon: FiType,
          iconClass: "bg-primary/15 text-primary",
          onClick: () => openMobileCategory("appearance"),
        },
      ],
    },
    {
      title: "Playback & Sound",
      rows: [
        {
          id: "audio",
          label: "Audio & Equalizer",
          subtitle: `${settings.audioQuality} • EQ ${settings.eqEnabled ? "On" : "Off"}`,
          icon: FiSliders,
          iconClass: "bg-blue-500/15 text-blue-400",
          onClick: () => openMobileCategory("audio"),
        },
        {
          id: "timer",
          label: "Sleep Timer",
          subtitle: timerState.isActive ? `Active • ${timerState.formattedTime}` : "Off",
          icon: FiMoon,
          iconClass: "bg-indigo-500/15 text-indigo-400",
          badge: timerState.isActive ? timerState.formattedTime : null,
          onClick: () => openMobileCategory("timer"),
        },
      ],
    },
    {
      title: "Library & System",
      rows: [
        {
          id: "downloads",
          label: "Offline Downloads",
          subtitle: `${downloadSnapshot.count} track${downloadSnapshot.count === 1 ? "" : "s"} • ${offlineDownloads.formatBytes(downloadSnapshot.totalBytes)}`,
          icon: FiDownload,
          iconClass: "bg-emerald-500/15 text-emerald-400",
          onClick: () => navigate("/downloads"),
        },
        {
          id: "data",
          label: "Data & Storage",
          subtitle: `Cached ${storageUsage.totalFormatted}`,
          icon: FiHardDrive,
          iconClass: "bg-cyan-500/15 text-cyan-400",
          onClick: () => openMobileCategory("data"),
        },
        {
          id: "about",
          label: "About RhythmBox",
          subtitle: `Version 2.2.0 • ${isOnline ? "Online" : "Offline"}`,
          icon: FiInfo,
          iconClass: "bg-violet-500/15 text-violet-400",
          onClick: () => openMobileCategory("about"),
        },
      ],
    },
  ];

  return (
    <div className="min-h-full pb-44 md:pb-28 px-4 md:px-8 py-5 md:py-6 max-w-6xl mx-auto space-y-5 md:space-y-6 select-none">
      {/* Hidden file input for import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Top Settings Title (Desktop always; Mobile only on root Settings menu) */}
      <div className={`${mobileSubPage ? "hidden md:block" : "block"} border-b border-line pb-4`}>
        <h1 className="text-2xl md:text-3xl font-display font-bold text-ink tracking-tight">
          Settings
        </h1>
        <p className="text-ink-muted text-xs md:text-sm mt-0.5">
          Customize surface glass, color themes, accents, equalizer, sleep timer, and backups.
        </p>
      </div>

      {/* Mobile Sub-Page Sticky Back Bar (< md when inside a section) */}
      <AnimatePresence initial={false}>
        {mobileSubPage && (
          <m.div
            key="mobile-back-bar"
            initial={{ opacity: 0, transform: "translate3d(20px, 0, 0)" }}
            animate={{ opacity: 1, transform: "translate3d(0, 0, 0)" }}
            exit={{
              opacity: 0,
              transform: "translate3d(16px, 0, 0)",
              transition: { duration: 0.14, ease: EASE_EXIT_BEZIER },
            }}
            transition={{ duration: 0.24, ease: EASE_DRAWER_BEZIER }}
            className="md:hidden flex items-center gap-3 pb-3 border-b border-line"
          >
            <button
              type="button"
              onClick={() => setMobileSubPage(null)}
              aria-label="Back to Settings"
              className="rb-pressable inline-flex items-center gap-1 pl-2 pr-3 py-1.5 rounded-full bg-tint hover:bg-tint-hover border border-line text-xs font-semibold text-ink cursor-pointer"
            >
              <FiChevronLeft size={16} />
              <span>Settings</span>
            </button>
            <h2 className="text-base font-display font-bold text-ink truncate">
              {activeCatMeta.label}
            </h2>
          </m.div>
        )}
      </AnimatePresence>

      {/* Mobile Native Grouped List Navigation (< md when at Settings root) */}
      {!mobileSubPage && (
        <m.div
          key="mobile-settings-root"
          initial={{ opacity: 0, transform: "translate3d(-18px, 0, 0)" }}
          animate={{ opacity: 1, transform: "translate3d(0, 0, 0)" }}
          transition={{ duration: 0.22, ease: EASE_DRAWER_BEZIER }}
          className="md:hidden space-y-5"
        >
          {mobileGroups.map((group) => (
            <section key={group.title} className="space-y-2">
              <h2 className="px-1 text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                {group.title}
              </h2>
              <div className="rb-panel border rounded-2xl overflow-hidden divide-y divide-line">
                {group.rows.map((row) => {
                  const Icon = row.icon;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={row.onClick}
                      className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-tint active:bg-tint-hover transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${row.iconClass}`}
                        >
                          <Icon size={17} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-ink truncate">
                            {row.label}
                          </div>
                          <div className="text-xs text-ink-muted truncate mt-0.5">
                            {row.subtitle}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {row.badge && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/15 text-primary border border-primary/30">
                            {row.badge}
                          </span>
                        )}
                        <FiChevronRight size={17} className="text-ink-subtle" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </m.div>
      )}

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
                className={`w-full flex items-center justify-between p-3 rounded-2xl text-left transition-[background-color,border-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer relative group ${isSelected
                  ? "bg-primary/12 text-ink border border-primary/35 shadow-sm"
                  : "hover:bg-tint text-ink-muted hover:text-ink border border-transparent"
                  }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`p-2 rounded-xl transition-colors ${isSelected
                      ? "bg-primary text-on-primary"
                      : "bg-tint text-ink-muted group-hover:text-ink"
                      }`}
                  >
                    <Icon size={16} />
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-semibold truncate ${isSelected ? "text-primary" : "text-ink"
                        }`}
                    >
                      {cat.label}
                    </div>
                    <div className="text-[11px] text-ink-muted truncate">
                      {cat.description}
                    </div>
                  </div>
                </div>

                {cat.badge && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/15 text-primary border border-primary/30 animate-pulse">
                    {cat.badge}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Right Detail Content Pane */}
        <main className={`${mobileSubPage ? "block" : "hidden md:block"} flex-1 min-w-0 w-full`}>
          <AnimatePresence mode="wait" initial={false}>
            {/* 1. Appearance Studio (Surface Style, Themes, Accents & Lyrics) */}
            {activeCategory === "appearance" && (
              <m.div
                key="appearance"
                initial={
                  typeof window !== "undefined" && window.innerWidth < 768
                    ? { opacity: 0, transform: "translate3d(32px, 0, 0)" }
                    : { opacity: 0, transform: "scale(0.985)" }
                }
                animate={{ opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }}
                exit={
                  typeof window !== "undefined" && window.innerWidth < 768
                    ? {
                        opacity: 0,
                        transform: "translate3d(24px, 0, 0)",
                        transition: { duration: 0.14, ease: EASE_EXIT_BEZIER },
                      }
                    : {
                        opacity: 0,
                        transform: "scale(0.99)",
                        transition: { duration: 0.12, ease: EASE_EXIT_BEZIER },
                      }
                }
                transition={{
                  duration: typeof window !== "undefined" && window.innerWidth < 768 ? 0.26 : 0.18,
                  ease:
                    typeof window !== "undefined" && window.innerWidth < 768
                      ? EASE_DRAWER_BEZIER
                      : EASE_OUT_BEZIER,
                }}
                className="rb-panel border rounded-3xl p-5 md:p-8 space-y-6 shadow-sm"
              >
                <div className="flex items-center gap-3 border-b border-line pb-4">
                  <div className="p-2.5 rounded-2xl bg-primary/12 text-primary">
                    <FiType size={22} />
                  </div>
                  <div>
                    <h2 className="text-lg md:text-xl font-bold text-ink">
                      Appearance Studio
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Switch between Simple Minimal and Liquid Glass, themes, accent colors, and lyrics display.
                    </p>
                  </div>
                </div>

                {/* Live Interactive Style Preview Card */}
                <div className="relative rounded-2xl overflow-hidden border border-line p-4 sm:p-6 bg-background/80">
                  {/* Crisp high-contrast shapes behind the glass so blur strength is visibly clear */}
                  {settings.surfaceStyle === "liquid" && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none flex items-center justify-between px-4 sm:px-8 overflow-hidden"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-16 h-16 rounded-2xl rotate-12 opacity-90"
                          style={{ background: "var(--rb-primary)" }}
                        />
                        <span className="w-10 h-20 rounded-full bg-blue-500/85 -rotate-12" />
                        <span className="w-12 h-12 rounded-full bg-pink-500/85" />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-4 h-24 rounded-full bg-cyan-400/85 rotate-12" />
                        <span className="w-14 h-14 rounded-2xl bg-violet-500/85 -rotate-6" />
                      </div>
                    </div>
                  )}

                  <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rb-dock rounded-2xl p-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-primary/20 border border-primary/35 flex items-center justify-center text-primary font-bold text-sm flex-shrink-0">
                        ♫
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-ink truncate">
                          Live Surface Preview
                        </div>
                        <div className="text-xs text-ink-muted truncate">
                          {settings.surfaceStyle === "liquid"
                            ? `Liquid Glass (${GLASS_INTENSITIES.find((g) => g.id === settings.glassIntensity)?.label ||
                            "Balanced"
                            } • ${GLASS_INTENSITIES.find((g) => g.id === settings.glassIntensity)?.blurPx || 20
                            }px)`
                            : "Simple Minimal"}{" "}
                          • {THEME_OPTIONS.find((t) => t.id === settings.theme)?.label || "Midnight Dark"}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-primary text-on-primary text-xs font-bold shadow-sm self-start sm:self-auto">
                      Active Accent
                    </span>
                  </div>
                </div>

                {/* Surface Style Switcher */}
                <div className="space-y-3">
                  <label className="text-xs font-semibold text-ink-muted uppercase tracking-wider block">
                    Surface Style
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {SURFACE_STYLES.map((styleOpt) => {
                      const isSelected = settings.surfaceStyle === styleOpt.id;
                      return (
                        <button
                          key={styleOpt.id}
                          type="button"
                          onClick={() => handleSettingChange("surfaceStyle", styleOpt.id)}
                          className={`p-4 rounded-2xl border text-left transition-[background-color,border-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer ${isSelected
                            ? "bg-primary/10 border-primary/60 shadow-sm"
                            : "rb-card hover:bg-tint"
                            }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-sm text-ink">
                              {styleOpt.label}
                            </span>
                            {isSelected && (
                              <span className="w-5 h-5 rounded-full bg-primary text-on-primary flex items-center justify-center flex-shrink-0">
                                <FiCheck size={12} strokeWidth={3} />
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-ink-muted mt-1 leading-snug">
                            {styleOpt.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Glass Blur Intensity & Adaptive Tier (shown when Liquid Glass is active) */}
                  {settings.surfaceStyle === "liquid" && (
                    <div className="pt-2 space-y-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-ink-muted uppercase tracking-wider">
                            Liquid Glass Blur Strength
                          </span>
                          <span className="text-primary font-mono font-bold capitalize">
                            {settings.glassIntensity}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2.5">
                          {GLASS_INTENSITIES.map((g) => (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => handleSettingChange("glassIntensity", g.id)}
                              className={`min-h-[24px] py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${settings.glassIntensity === g.id
                                ? "bg-primary text-on-primary border-primary shadow-sm"
                                : "rb-card text-ink-muted hover:text-ink"
                                }`}
                            >
                              {g.label} ({g.blurPx}px)
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2 border-t border-line/60 pt-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-ink-muted uppercase tracking-wider">
                            Adaptive Glass Quality
                          </span>
                          <span className="text-primary font-mono font-bold capitalize">
                            {settings.glassQuality === "auto"
                              ? `Auto (${detectGlassTier()})`
                              : settings.glassQuality}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {GLASS_QUALITY_OPTIONS.map((opt) => {
                            const isSelected = settings.glassQuality === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => handleSettingChange("glassQuality", opt.id)}
                                aria-pressed={isSelected}
                                title={opt.description}
                                className={`min-h-[24px] py-2.5 px-3 rounded-xl text-xs font-semibold border text-left transition-colors cursor-pointer ${isSelected
                                  ? "bg-primary/15 text-primary border-primary/60 shadow-sm"
                                  : "rb-card text-ink-muted hover:text-ink"
                                  }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span>{opt.shortLabel}</span>
                                  {isSelected && <FiCheck size={13} />}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Color Theme Swatches */}
                <div className="space-y-2.5 border-t border-line pt-5">
                  <label className="text-xs font-semibold text-ink-muted uppercase tracking-wider block">
                    Color Theme
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {THEME_OPTIONS.map((option) => {
                      const isSelected = settings.theme === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => handleSettingChange("theme", option.id)}
                          className={`p-4 rounded-2xl border text-left transition-[background-color,border-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer flex items-start gap-3.5 ${isSelected
                            ? "bg-primary/10 border-primary/60 shadow-sm"
                            : "rb-card hover:bg-tint"
                            }`}
                        >
                          <span
                            className="w-10 h-10 rounded-xl border border-line-strong flex-shrink-0 shadow-sm"
                            style={{ background: option.swatchBg }}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-sm text-ink">
                                {option.label}
                              </span>
                              {isSelected && (
                                <span className="w-5 h-5 rounded-full bg-primary text-on-primary flex items-center justify-center flex-shrink-0">
                                  <FiCheck size={12} strokeWidth={3} />
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-ink-muted mt-0.5 leading-snug">
                              {option.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Accent Color Palette */}
                <div className="space-y-2.5 border-t border-line pt-5">
                  <label className="text-xs font-semibold text-ink-muted uppercase tracking-wider block">
                    Accent Color & Album Sync
                  </label>
                  <div className="flex flex-wrap gap-2.5">
                    {ACCENT_OPTIONS.map((acc) => {
                      const isSelected = settings.accentColor === acc.id;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => handleSettingChange("accentColor", acc.id)}
                          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-semibold transition-[background-color,border-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer ${isSelected
                            ? "border-ink bg-tint-hover text-ink shadow-sm"
                            : "rb-card text-ink-muted hover:text-ink"
                            }`}
                        >
                          <span
                            className="w-4 h-4 rounded-full border border-white/25 flex-shrink-0"
                            style={{ background: acc.hex }}
                          />
                          <span>{acc.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Lyrics & Fullscreen Backdrop Settings */}
                <div className="space-y-5 border-t border-line pt-5">
                  <div>
                    <label
                      htmlFor="preferred-lyrics-provider"
                      className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-2"
                    >
                      Default Lyrics Provider
                    </label>
                    <select
                      id="preferred-lyrics-provider"
                      value={settings.lyricsProvider}
                      onChange={(e) =>
                        handleSettingChange("lyricsProvider", e.target.value)
                      }
                      className="w-full rb-card rounded-2xl px-4 py-3 text-sm text-ink focus:outline-none focus:border-primary/50 transition-colors cursor-pointer"
                    >
                      {AVAILABLE_PROVIDERS.map((p) => (
                        <option
                          key={p.id}
                          value={p.id}
                          className="bg-elevated text-ink"
                        >
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Lyrics Text Size */}
                  <div className="border-t border-line pt-4">
                    <div className="flex items-center justify-between mb-2.5">
                      <label className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
                        Lyrics Text Size
                      </label>
                      <span className="text-xs font-bold text-primary px-2.5 py-0.5 rounded-full bg-primary/10 border border-primary/20 tabular-nums">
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
                          className={`py-3 px-3 rounded-2xl text-xs font-semibold border transition-[background-color,border-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer ${settings.lyricsFontSize === s.id
                            ? "bg-primary/15 border-primary text-primary shadow-sm"
                            : "rb-card text-ink-muted hover:text-ink"
                            }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Lyrics Alignment */}
                  <div className="border-t border-line pt-4">
                    <label className="text-xs font-semibold text-ink-muted uppercase tracking-wider block mb-2.5">
                      Lyrics Alignment
                    </label>
                    <div className="grid grid-cols-3 gap-2.5">
                      {LYRICS_ALIGNMENT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={settings.lyricsAlignment === opt.id}
                          onClick={() => handleSettingChange("lyricsAlignment", opt.id)}
                          className={`min-h-[36px] py-2.5 px-3 rounded-2xl text-xs font-semibold border transition-[background-color,border-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer ${
                            settings.lyricsAlignment === opt.id
                              ? "bg-primary/15 border-primary text-primary shadow-sm"
                              : "rb-card text-ink-muted hover:text-ink"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Progressive Karaoke Highlighting */}
                  <div className="flex items-center justify-between py-4 border-t border-line">
                    <div className="pr-4">
                      <div className="text-sm font-semibold text-ink">
                        Word-by-Word Karaoke Highlighting
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5">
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
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-[180ms] ease-[var(--ease-out)] focus:outline-none ${settings.karaokeHighlight ? "bg-primary" : "bg-tint-hover"
                        }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition-transform duration-[180ms] ease-[var(--ease-out)] ${settings.karaokeHighlight ? "translate-x-5" : "translate-x-0"
                          }`}
                      />
                    </button>
                  </div>

                  {/* Keep Screen Awake in Lyrics Mode */}
                  <div className="flex items-center justify-between py-4 border-t border-line">
                    <div className="pr-4">
                      <div className="text-sm font-semibold text-ink">
                        Keep Screen Awake in Lyrics
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5">
                        Prevents display sleep while lyrics are open and audio is playing.
                      </p>
                      {typeof window !== "undefined" && window.isSecureContext === false ? (
                        <p className="text-[11px] text-amber-500 mt-1">
                          Requires HTTPS on mobile devices — open via Vercel preview or production URL.
                        </p>
                      ) : (
                        typeof navigator !== "undefined" &&
                        !navigator.wakeLock && (
                          <p className="text-[11px] text-ink-subtle mt-1">
                            Not supported by this browser.
                          </p>
                        )
                      )}
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.keepScreenAwakeLyrics}
                      onClick={() =>
                        handleSettingChange(
                          "keepScreenAwakeLyrics",
                          !settings.keepScreenAwakeLyrics
                        )
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-[180ms] ease-[var(--ease-out)] focus:outline-none ${settings.keepScreenAwakeLyrics ? "bg-primary" : "bg-tint-hover"
                        }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition-transform duration-[180ms] ease-[var(--ease-out)] ${settings.keepScreenAwakeLyrics ? "translate-x-5" : "translate-x-0"
                          }`}
                      />
                    </button>
                  </div>

                  {/* Fullscreen Background Style */}
                  <div className="border-t border-line pt-4">
                    <label className="text-xs font-semibold text-ink-muted uppercase tracking-wider block mb-2.5">
                      Fullscreen Player Background
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {BG_VISUALIZER_OPTIONS.map((opt) => {
                        const isActive = settings.bgVisualizer === opt.id;
                        return (
                          <div
                            key={opt.id}
                            {...getInteractiveProps(() =>
                              handleSettingChange("bgVisualizer", opt.id)
                            )}
                            aria-pressed={isActive}
                            className={`p-4 rounded-2xl border transition-[background-color,border-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer ${
                              isActive
                                ? "bg-primary/10 border-primary/50 text-ink shadow-sm"
                                : "rb-card text-ink-muted hover:text-ink"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-sm text-ink">
                                {opt.label}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-tint border border-line text-ink-muted">
                                  {opt.badge}
                                </span>
                                {isActive && (
                                  <FiCheck size={16} className="text-primary" />
                                )}
                              </div>
                            </div>
                            <p className="text-xs text-ink-muted mt-1.5">
                              {opt.description}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Progress Bar Style */}
                  <div className="border-t border-line pt-4">
                    <label className="text-xs font-semibold text-ink-muted uppercase tracking-wider block mb-2.5">
                      Progress Bar Style
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {PROGRESS_BAR_OPTIONS.map((opt) => {
                        const isActive = settings.progressBarStyle === opt.id;
                        return (
                          <div
                            key={opt.id}
                            {...getInteractiveProps(() =>
                              handleSettingChange("progressBarStyle", opt.id)
                            )}
                            onClick={() =>
                              handleSettingChange("progressBarStyle", opt.id)
                            }
                            aria-pressed={isActive}
                            className={`p-4 rounded-2xl border transition-[background-color,border-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer flex flex-col gap-2.5 ${
                              isActive
                                ? "bg-primary/10 border-primary/50 text-ink shadow-sm"
                                : "rb-card text-ink-muted hover:text-ink"
                            }`}
                          >
                            {/* Live Miniature Preview */}
                            <div
                              aria-hidden="true"
                              className="h-7 px-1 flex items-center w-full"
                            >
                              {opt.id === "m3-split" && (
                                <div className="relative w-full flex items-center gap-1.5">
                                  <div className="h-2 w-[52%] rounded-full bg-primary" />
                                  <div className="w-1 h-4.5 rounded-full bg-primary shrink-0" />
                                  <div className="relative h-2 flex-1 rounded-full bg-tint-hover">
                                    <span className="absolute right-0.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-primary/70" />
                                  </div>
                                </div>
                              )}
                              {opt.id === "m3-wavy" && (
                                <div className="relative w-full flex items-center gap-1.5">
                                  <svg
                                    viewBox="0 0 84 16"
                                    className="h-4 w-[52%] text-primary shrink-0 overflow-visible"
                                  >
                                    <path
                                      d="M0 8 Q 7 2, 14 8 T 28 8 T 42 8 T 56 8 T 70 8 T 84 8"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="3.2"
                                      strokeLinecap="round"
                                    />
                                  </svg>
                                  <div className="w-1 h-4.5 rounded-full bg-primary shrink-0" />
                                  <div className="relative h-2 flex-1 rounded-full bg-tint-hover">
                                    <span className="absolute right-0.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-primary/70" />
                                  </div>
                                </div>
                              )}
                              {opt.id === "glass-pill" && (
                                <div className="relative w-full h-3 rounded-full bg-tint-hover overflow-hidden">
                                  <div className="h-full w-[58%] rounded-full bg-primary/85" />
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-sm text-ink">
                                {opt.shortLabel}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-tint border border-line text-ink-muted">
                                  {opt.badge}
                                </span>
                                {isActive && (
                                  <FiCheck size={15} className="text-primary" />
                                )}
                              </div>
                            </div>
                            <p className="text-xs text-ink-muted leading-snug">
                              {opt.description}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </m.div>
            )}

            {/* 2. Audio & Equalizer */}
            {activeCategory === "audio" && (
              <m.div
                key="audio"
                initial={
                  typeof window !== "undefined" && window.innerWidth < 768
                    ? { opacity: 0, transform: "translate3d(32px, 0, 0)" }
                    : { opacity: 0, transform: "scale(0.985)" }
                }
                animate={{ opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }}
                exit={
                  typeof window !== "undefined" && window.innerWidth < 768
                    ? {
                        opacity: 0,
                        transform: "translate3d(24px, 0, 0)",
                        transition: { duration: 0.14, ease: EASE_EXIT_BEZIER },
                      }
                    : {
                        opacity: 0,
                        transform: "scale(0.99)",
                        transition: { duration: 0.12, ease: EASE_EXIT_BEZIER },
                      }
                }
                transition={{
                  duration: typeof window !== "undefined" && window.innerWidth < 768 ? 0.26 : 0.18,
                  ease:
                    typeof window !== "undefined" && window.innerWidth < 768
                      ? EASE_DRAWER_BEZIER
                      : EASE_OUT_BEZIER,
                }}
                className="rb-panel border rounded-3xl p-5 md:p-8 space-y-6 shadow-sm"
              >
                <div className="flex items-center gap-3 border-b border-line pb-4">
                  <div className="p-2.5 rounded-2xl bg-primary/10 text-primary">
                    <FiSliders size={22} />
                  </div>
                  <div>
                    <h2 className="text-lg md:text-xl font-bold text-ink">
                      Audio & Streaming Quality
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Select CDN stream bitrate and real-time audio processing settings.
                    </p>
                  </div>
                </div>

                {/* Bitrate Selector Cards */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
                    Streaming Fidelity
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {AUDIO_QUALITIES.map((q) => {
                      const isSelected = settings.audioQuality === q.id;
                      return (
                        <div
                          key={q.id}
                          onClick={() => handleSettingChange("audioQuality", q.id)}
                          className={`p-4 rounded-2xl border transition-[background-color,border-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer relative ${isSelected
                            ? "bg-primary/10 border-primary/60 text-ink shadow-sm"
                            : "rb-card text-ink-muted hover:text-ink"
                            }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-sm text-ink">
                              {q.label}
                            </span>
                            {isSelected && (
                              <span className="w-5 h-5 rounded-full bg-primary text-on-primary flex items-center justify-center">
                                <FiCheck size={12} strokeWidth={3} />
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-ink-muted mt-1">{q.description}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 5-Band Web Audio Equalizer */}
                <div className="space-y-2 border-t border-line pt-5">
                  <label className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
                    Sound Equalizer
                  </label>
                  <EqualizerPanel />
                </div>

                {/* Secondary Toggles */}
                <div className="divide-y divide-line border-t border-line pt-2">
                  {/* Crossfade & Gapless */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4">
                    <div className="pr-4">
                      <div className="text-sm font-semibold text-ink flex items-center gap-2">
                        <FiSliders size={16} className="text-primary" />
                        Gapless Crossfade
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5">
                        Smoothly blends tracks into each other without track-change silence.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {CROSSFADE_OPTIONS.map((opt) => {
                        const isSelected = Number(settings.crossfadeDuration) === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSettingChange("crossfadeDuration", opt.id)}
                            aria-pressed={isSelected}
                            className={`min-h-[28px] px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                              isSelected
                                ? "bg-primary text-on-primary border-primary shadow-sm"
                                : "bg-tint hover:bg-tint-hover text-ink-muted hover:text-ink border-line"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Audio Output Device Picker (Hidden when unsupported) */}
                  <AudioOutputPicker variant="settings" />

                  {/* Volume Normalization */}
                  <div className="flex items-center justify-between py-4">
                    <div className="pr-4">
                      <div className="text-sm font-semibold text-ink flex items-center gap-2">
                        <FiVolume2 size={16} className="text-primary" />
                        Volume Normalization
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5">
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
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-[180ms] ease-[var(--ease-out)] focus:outline-none ${settings.volumeNormalization ? "bg-primary" : "bg-tint-hover"
                        }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition-transform duration-[180ms] ease-[var(--ease-out)] ${settings.volumeNormalization ? "translate-x-5" : "translate-x-0"
                          }`}
                      />
                    </button>
                  </div>

                  {/* Autoplay Recommended */}
                  <div className="flex items-center justify-between py-4">
                    <div className="pr-4">
                      <div className="text-sm font-semibold text-ink flex items-center gap-2">
                        <FiRadio size={16} className="text-primary" />
                        Autoplay Similar Tracks
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5">
                        Keeps music streaming seamlessly when your current queue finishes.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.autoplay}
                      onClick={() => handleSettingChange("autoplay", !settings.autoplay)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-[180ms] ease-[var(--ease-out)] focus:outline-none ${settings.autoplay ? "bg-primary" : "bg-tint-hover"
                        }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition-transform duration-[180ms] ease-[var(--ease-out)] ${settings.autoplay ? "translate-x-5" : "translate-x-0"
                          }`}
                      />
                    </button>
                  </div>

                  {/* Queue Persistence */}
                  <div className="flex items-center justify-between py-4">
                    <div className="pr-4">
                      <div className="text-sm font-semibold text-ink flex items-center gap-2">
                        <FiList size={16} className="text-primary" />
                        Remember Playback Queue
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5">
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
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-[180ms] ease-[var(--ease-out)] focus:outline-none ${settings.queuePersistence ? "bg-primary" : "bg-tint-hover"
                        }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition-transform duration-[180ms] ease-[var(--ease-out)] ${settings.queuePersistence ? "translate-x-5" : "translate-x-0"
                          }`}
                      />
                    </button>
                  </div>
                </div>
              </m.div>
            )}

            {/* 3. Sleep Timer */}
            {activeCategory === "timer" && (
              <m.div
                key="timer"
                initial={
                  typeof window !== "undefined" && window.innerWidth < 768
                    ? { opacity: 0, transform: "translate3d(32px, 0, 0)" }
                    : { opacity: 0, transform: "scale(0.985)" }
                }
                animate={{ opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }}
                exit={
                  typeof window !== "undefined" && window.innerWidth < 768
                    ? {
                        opacity: 0,
                        transform: "translate3d(24px, 0, 0)",
                        transition: { duration: 0.14, ease: EASE_EXIT_BEZIER },
                      }
                    : {
                        opacity: 0,
                        transform: "scale(0.99)",
                        transition: { duration: 0.12, ease: EASE_EXIT_BEZIER },
                      }
                }
                transition={{
                  duration: typeof window !== "undefined" && window.innerWidth < 768 ? 0.26 : 0.18,
                  ease:
                    typeof window !== "undefined" && window.innerWidth < 768
                      ? EASE_DRAWER_BEZIER
                      : EASE_OUT_BEZIER,
                }}
                className="rb-panel border rounded-3xl p-5 md:p-8 space-y-6 shadow-sm"
              >
                <div className="flex items-center justify-between border-b border-line pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-indigo-500/10 text-indigo-400">
                      <FiMoon size={22} />
                    </div>
                    <div>
                      <h2 className="text-lg md:text-xl font-bold text-ink">
                        Sleep Timer
                      </h2>
                      <p className="text-xs text-ink-muted">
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
                  <div className="p-5 rounded-2xl rb-card border-primary/35 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <FiClock
                        size={26}
                        className="text-primary animate-spin"
                        style={{ animationDuration: "10s" }}
                      />
                      <div>
                        <div className="text-sm font-bold text-ink">
                          {timerState.mode === "end-of-song"
                            ? "Stopping at end of current track"
                            : `Stopping in ${timerState.formattedTime}`}
                        </div>
                        <p className="text-xs text-ink-muted mt-0.5">
                          Volume will smoothly fade down over 5s before stopping.
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={handleCancelTimer}
                      className="px-5 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 text-xs font-semibold transition-colors cursor-pointer w-full sm:w-auto"
                    >
                      Cancel Timer
                    </button>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
                        Quick Duration Presets
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[15, 30, 45, 60].map((mins) => (
                          <button
                            key={mins}
                            onClick={() => handleStartTimer(mins)}
                            className="p-3.5 rounded-2xl rb-card hover:bg-tint text-center transition-[background-color,border-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer group"
                          >
                            <div className="text-base font-bold text-ink group-hover:text-primary transition-colors">
                              {mins}m
                            </div>
                            <div className="text-[11px] text-ink-muted mt-0.5">
                              {mins} Minutes
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={handleStartEndOfSongTimer}
                      className="w-full p-4 rounded-2xl rb-card hover:bg-primary/10 hover:border-primary/35 flex items-center justify-center gap-2.5 text-sm font-semibold text-ink-muted hover:text-primary transition-[background-color,border-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer"
                    >
                      <FiMoon size={16} />
                      Stop at End of Current Song
                    </button>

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
                        className="flex-1 rb-card rounded-2xl px-4 py-3 text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-primary/50 transition-colors"
                      />
                      <button
                        type="submit"
                        disabled={
                          !customTimerMinutes || parseInt(customTimerMinutes, 10) <= 0
                        }
                        className="px-6 py-3 rounded-2xl bg-primary text-on-primary font-semibold text-sm hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-[opacity,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer"
                      >
                        Set Timer
                      </button>
                    </form>
                  </div>
                )}
              </m.div>
            )}

            {/* 4. Data Management & Storage */}
            {activeCategory === "data" && (
              <m.div
                key="data"
                initial={
                  typeof window !== "undefined" && window.innerWidth < 768
                    ? { opacity: 0, transform: "translate3d(32px, 0, 0)" }
                    : { opacity: 0, transform: "scale(0.985)" }
                }
                animate={{ opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }}
                exit={
                  typeof window !== "undefined" && window.innerWidth < 768
                    ? {
                        opacity: 0,
                        transform: "translate3d(24px, 0, 0)",
                        transition: { duration: 0.14, ease: EASE_EXIT_BEZIER },
                      }
                    : {
                        opacity: 0,
                        transform: "scale(0.99)",
                        transition: { duration: 0.12, ease: EASE_EXIT_BEZIER },
                      }
                }
                transition={{
                  duration: typeof window !== "undefined" && window.innerWidth < 768 ? 0.26 : 0.18,
                  ease:
                    typeof window !== "undefined" && window.innerWidth < 768
                      ? EASE_DRAWER_BEZIER
                      : EASE_OUT_BEZIER,
                }}
                className="rb-panel border rounded-3xl p-5 md:p-8 space-y-6 shadow-sm"
              >
                <div className="flex items-center gap-3 border-b border-line pb-4">
                  <div className="p-2.5 rounded-2xl bg-emerald-500/10 text-emerald-500">
                    <FiHardDrive size={22} />
                  </div>
                  <div>
                    <h2 className="text-lg md:text-xl font-bold text-ink">
                      Data Management & Storage
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Export and restore your personal music library and manage disk space.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl rb-card space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span>
                      Local Data:{" "}
                      <strong className="text-ink">
                        {storageUsage.localStorageFormatted}
                      </strong>
                    </span>
                    <span>
                      Total Cached:{" "}
                      <strong className="text-ink">
                        {storageUsage.totalFormatted}
                      </strong>
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-tint-hover rounded-full overflow-hidden">
                    <div
                      className="h-full w-full bg-primary rounded-full origin-left transition-transform duration-[var(--dur-base)] ease-[var(--ease-snappy)]"
                      style={{ transform: "scaleX(0.24)" }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate("/downloads")}
                  className="w-full p-4 rounded-2xl rb-card hover:bg-tint hover:border-primary/35 flex items-center justify-between transition-[background-color,border-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer group"
                >
                  <div className="text-left">
                    <div className="text-sm font-semibold text-ink group-hover:text-primary transition-colors">
                      Offline Downloads Manager
                    </div>
                    <p className="text-xs text-ink-muted mt-0.5">
                      {downloadSnapshot.count} track{downloadSnapshot.count === 1 ? "" : "s"} saved •{" "}
                      {offlineDownloads.formatBytes(downloadSnapshot.totalBytes)}
                    </p>
                  </div>
                  <FiChevronRight size={18} className="text-ink-muted group-hover:text-primary" />
                </button>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    onClick={handleExportBackup}
                    className="p-4 rounded-2xl rb-card hover:bg-tint flex items-center justify-center gap-2 text-sm font-semibold text-ink transition-[background-color,border-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer"
                  >
                    <FiDownload size={16} className="text-primary" />
                    Export Backup (.json)
                  </button>

                  <button
                    onClick={handleImportClick}
                    className="p-4 rounded-2xl rb-card hover:bg-tint flex items-center justify-center gap-2 text-sm font-semibold text-ink transition-[background-color,border-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer"
                  >
                    <FiUpload size={16} className="text-cyan-500" />
                    Restore Backup (.json)
                  </button>

                  <button
                    onClick={handleClearCache}
                    disabled={isClearingCache}
                    className="p-4 rounded-2xl rb-card hover:bg-red-500/10 hover:border-red-500/25 flex items-center justify-center gap-2 text-sm font-semibold text-ink-muted hover:text-red-500 transition-[background-color,border-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer disabled:opacity-50"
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
                initial={
                  typeof window !== "undefined" && window.innerWidth < 768
                    ? { opacity: 0, transform: "translate3d(32px, 0, 0)" }
                    : { opacity: 0, transform: "scale(0.985)" }
                }
                animate={{ opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }}
                exit={
                  typeof window !== "undefined" && window.innerWidth < 768
                    ? {
                        opacity: 0,
                        transform: "translate3d(24px, 0, 0)",
                        transition: { duration: 0.14, ease: EASE_EXIT_BEZIER },
                      }
                    : {
                        opacity: 0,
                        transform: "scale(0.99)",
                        transition: { duration: 0.12, ease: EASE_EXIT_BEZIER },
                      }
                }
                transition={{
                  duration: typeof window !== "undefined" && window.innerWidth < 768 ? 0.26 : 0.18,
                  ease:
                    typeof window !== "undefined" && window.innerWidth < 768
                      ? EASE_DRAWER_BEZIER
                      : EASE_OUT_BEZIER,
                }}
                className="hidden md:block rb-panel border rounded-3xl p-5 md:p-8 space-y-6 shadow-sm"
              >
                <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-500">
                      <FiCommand size={22} />
                    </div>
                    <div>
                      <h2 className="text-lg md:text-xl font-bold text-ink">
                        Keyboard Shortcuts
                      </h2>
                      <p className="text-xs text-ink-muted">
                        High-efficiency desktop hotkeys for instant playback control.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsShortcutsOpen(true)}
                    className="px-3.5 py-2 rounded-xl bg-tint hover:bg-tint-hover border border-line text-xs font-semibold text-ink transition-colors cursor-pointer shrink-0"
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
                    { key: "Ctrl+K / /", desc: "Open Quick Search Palette" },
                    { key: "Esc", desc: "Close overlay / Exit fullscreen" },
                    { key: "?", desc: "Toggle Keyboard Shortcuts modal" },
                  ].map((sc) => (
                    <div
                      key={sc.key}
                      className="flex items-center justify-between p-3.5 rounded-2xl rb-card text-sm"
                    >
                      <span className="text-ink-muted font-medium">{sc.desc}</span>
                      <kbd className="px-3 py-1 bg-tint text-ink rounded-xl font-mono text-xs font-semibold border border-line shadow-sm">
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
                initial={
                  typeof window !== "undefined" && window.innerWidth < 768
                    ? { opacity: 0, transform: "translate3d(32px, 0, 0)" }
                    : { opacity: 0, transform: "scale(0.985)" }
                }
                animate={{ opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }}
                exit={
                  typeof window !== "undefined" && window.innerWidth < 768
                    ? {
                        opacity: 0,
                        transform: "translate3d(24px, 0, 0)",
                        transition: { duration: 0.14, ease: EASE_EXIT_BEZIER },
                      }
                    : {
                        opacity: 0,
                        transform: "scale(0.99)",
                        transition: { duration: 0.12, ease: EASE_EXIT_BEZIER },
                      }
                }
                transition={{
                  duration: typeof window !== "undefined" && window.innerWidth < 768 ? 0.26 : 0.18,
                  ease:
                    typeof window !== "undefined" && window.innerWidth < 768
                      ? EASE_DRAWER_BEZIER
                      : EASE_OUT_BEZIER,
                }}
                className="rb-panel border rounded-3xl p-5 md:p-8 space-y-6 shadow-sm"
              >
                <div className="flex items-center gap-3 border-b border-line pb-4">
                  <div className="p-2.5 rounded-2xl bg-blue-500/10 text-blue-500">
                    <FiInfo size={22} />
                  </div>
                  <div>
                    <h2 className="text-lg md:text-xl font-bold text-ink">
                      About RhythmBox
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Version 2.2.0 • Production (main)
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-line text-xs text-ink-muted space-y-3">
                  <div className="flex items-center justify-between pt-3">
                    <span className="font-medium">Connection Status</span>
                    <span className="flex items-center gap-2 font-semibold text-ink">
                      <span
                        className={`w-2 h-2 rounded-full ${isOnline ? "bg-primary animate-pulse" : "bg-amber-400"
                          }`}
                      />
                      {isOnline ? "Online" : "Offline Mode"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-3">
                    <span className="font-medium">Audio Engine & Stack</span>
                    <span className="text-ink font-medium">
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
