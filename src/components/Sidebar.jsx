import React, { useState, useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { m } from "framer-motion";
import {
  MdHomeFilled,
  MdExplore,
  MdLibraryMusic,
  MdMenu,
  MdChevronLeft,
  MdHistory,
  MdFavorite,
  MdSettings,
  MdOfflinePin,
} from "react-icons/md";
import { FiLayers, FiSun, FiMoon, FiMonitor } from "react-icons/fi";
import { usePlayerState } from "../context/PlayerContext";
import { settingsManager } from "../services/settingsManager";
import { getNextThemeInCycle, THEME_OPTIONS } from "../utils/theme";
import { createPointerSheenHandler } from "../utils/pointerSheen";
import { useToast } from "../context/ToastContext";
import SafeImage from "./SafeImage";

const Sidebar = () => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [settings, setSettings] = useState(() => settingsManager.getSettings());
  const location = useLocation();
  const navigate = useNavigate();
  const { playlists } = usePlayerState();
  const { addToast } = useToast();
  const handlePointerMove = useMemo(() => createPointerSheenHandler(), []);

  useEffect(() => {
    return settingsManager.subscribe(setSettings);
  }, []);

  const handleToggleSurface = () => {
    const nextSurface = settings.surfaceStyle === "liquid" ? "simple" : "liquid";
    settingsManager.setSetting("surfaceStyle", nextSurface);
    addToast(
      nextSurface === "liquid" ? "Surface: Liquid Glass" : "Surface: Simple Minimal",
      "info",
      1800
    );
  };

  const handleCycleTheme = () => {
    const nextTheme = getNextThemeInCycle(settings.theme);
    settingsManager.setSetting("theme", nextTheme);
    const label = THEME_OPTIONS.find((t) => t.id === nextTheme)?.label || nextTheme;
    addToast(`Theme: ${label}`, "info", 1800);
  };

  const renderThemeIcon = () => {
    if (settings.theme === "light") return <FiSun size={18} className="text-amber-500 flex-shrink-0" />;
    if (settings.theme === "system") return <FiMonitor size={18} className="flex-shrink-0" />;
    return (
      <FiMoon
        size={18}
        className={`flex-shrink-0 ${settings.theme === "amoled" ? "text-primary" : ""}`}
      />
    );
  };

  const currentThemeShort =
    settings.theme === "amoled"
      ? "AMOLED"
      : settings.theme === "light"
      ? "White"
      : settings.theme === "system"
      ? "System"
      : "Dark";

  const navItems = [
    { path: "/", icon: MdHomeFilled, label: "Home" },
    { path: "/explore", icon: MdExplore, label: "Explore" },
    { path: "/playlists", icon: MdLibraryMusic, label: "Playlists" },
    { path: "/favorites", icon: MdFavorite, label: "Favorites" },
    { path: "/history", icon: MdHistory, label: "History" },
  ];

  const desktopNavItems = [
    ...navItems,
    { path: "/downloads", icon: MdOfflinePin, label: "Downloads" },
    { path: "/settings", icon: MdSettings, label: "Settings" },
  ];

  const isActive = (path) => location.pathname === path;

  return (
    <>
      {/* Desktop / Tablet Sidebar */}
      <aside
        onPointerMove={handlePointerMove}
        className={`hidden md:flex flex-col h-full rb-chrome rb-pointer-glass border-r border-line relative z-40 transition-colors duration-[var(--dur-fast)] flex-shrink-0 ${
          isCollapsed ? "w-[74px]" : "w-[236px]"
        }`}
      >
        {/* Header / Collapse Toggle */}
        <div className="px-4 flex items-center justify-between h-16 border-b border-line/60 flex-shrink-0">
          {!isCollapsed && (
            <button
              type="button"
              onClick={() => navigate("/")}
              className="flex items-center gap-2.5 font-display font-extrabold text-xl text-ink tracking-tight cursor-pointer"
            >
              <img
                src="/favicon.svg"
                alt=""
                width="28"
                height="28"
                decoding="async"
                className="w-7 h-7 rounded-lg flex-shrink-0"
              />
              <span>RhythmBox</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`p-2 hover:bg-tint-hover rounded-xl transition-colors text-ink-muted hover:text-ink cursor-pointer ${
              isCollapsed ? "mx-auto" : ""
            }`}
          >
            {isCollapsed ? <MdMenu size={22} /> : <MdChevronLeft size={22} />}
          </button>
        </div>

        {/* Navigation Links */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1 no-scrollbar">
          {desktopNavItems.map((item) => {
            const active = isActive(item.path);
            return (
              <Link to={item.path} key={item.path} aria-label={item.label} className="block">
                <div
                  title={isCollapsed ? item.label : undefined}
                  className={`flex items-center gap-3.5 px-3 py-2.5 rounded-xl transition-colors duration-150 group relative overflow-hidden ${
                    active
                      ? "text-primary font-semibold"
                      : "text-ink-muted hover:text-ink hover:bg-tint"
                  } ${isCollapsed ? "justify-center px-0" : ""}`}
                >
                  {active && (
                    <m.div
                      layoutId="activeNav"
                      className="absolute inset-0 bg-primary/14 border border-primary/25 rounded-xl"
                      initial={false}
                      transition={{ type: "spring", stiffness: 360, damping: 32 }}
                    />
                  )}
                  <item.icon
                    size={21}
                    className={`relative z-10 flex-shrink-0 ${active ? "text-primary" : ""}`}
                  />
                  {!isCollapsed && (
                    <span className="relative z-10 text-sm whitespace-nowrap truncate">
                      {item.label}
                    </span>
                  )}
                </div>
              </Link>
            );
          })}

          {/* Pinned Library Playlists */}
          {!isCollapsed && playlists?.length > 0 && (
            <div className="pt-4 mt-4 border-t border-line/70">
              <div className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-ink-subtle flex items-center justify-between">
                <span>Library</span>
                <span className="tabular-nums">{playlists.length}</span>
              </div>
              <div className="space-y-1">
                {playlists.slice(0, 5).map((pl) => {
                  const plPath = `/playlist/${pl.id}`;
                  const active = location.pathname === plPath;
                  const thumb =
                    pl.image ||
                    pl.songs?.[0]?.image ||
                    "https://placehold.co/64x64/1f1f22/FFFFFF?text=M";
                  return (
                    <Link
                      key={pl.id}
                      to={plPath}
                      className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors truncate ${
                        active
                          ? "bg-primary/15 text-primary"
                          : "text-ink-muted hover:text-ink hover:bg-tint"
                      }`}
                    >
                      <SafeImage
                        src={thumb}
                        alt=""
                        width={28}
                        height={28}
                        className="w-7 h-7 rounded-lg object-cover bg-tint flex-shrink-0"
                        loading="lazy"
                      />
                      <span className="truncate">{pl.name}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Desktop Footer Controls: Surface Style & Switch Theme */}
        <div className="p-2.5 border-t border-line/70 space-y-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={handleToggleSurface}
            title={
              settings.surfaceStyle === "liquid"
                ? "Surface Style: Liquid Glass (click for Simple)"
                : "Surface Style: Simple (click for Liquid Glass)"
            }
            aria-label="Toggle Surface Style"
            className={`w-full rb-glass-pill flex items-center gap-3 px-2.5 py-2 rounded-xl border transition-colors cursor-pointer ${
              isCollapsed ? "justify-center px-0" : "justify-between"
            } ${
              settings.surfaceStyle === "liquid"
                ? "bg-primary/14 border-primary/30 text-primary"
                : "bg-tint hover:bg-tint-hover border-line text-ink-muted hover:text-ink"
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <FiLayers size={18} className="flex-shrink-0" />
              {!isCollapsed && (
                <span className="text-xs font-semibold truncate">Surface Style</span>
              )}
            </span>
            {!isCollapsed && (
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full flex-shrink-0 ${
                  settings.surfaceStyle === "liquid"
                    ? "bg-primary text-on-primary"
                    : "bg-elevated border border-line text-ink-muted"
                }`}
              >
                {settings.surfaceStyle === "liquid" ? "Glass" : "Simple"}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleCycleTheme}
            title={`Switch Theme (Current: ${currentThemeShort})`}
            aria-label="Switch Theme"
            className={`w-full rb-glass-pill flex items-center gap-3 px-2.5 py-2 rounded-xl bg-tint hover:bg-tint-hover border border-line text-ink-muted hover:text-ink transition-colors cursor-pointer ${
              isCollapsed ? "justify-center px-0" : "justify-between"
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              {renderThemeIcon()}
              {!isCollapsed && (
                <span className="text-xs font-semibold truncate text-ink">Switch Theme</span>
              )}
            </span>
            {!isCollapsed && (
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-elevated border border-line text-ink-muted flex-shrink-0">
                {currentThemeShort}
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Native Floating Navigation Capsule */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-2 left-3 right-3 z-50 rb-dock rb-pointer-glass rounded-2xl flex justify-around items-center px-1.5 py-1.5 md:hidden pb-safe"
      >
        {navItems.map((item) => {
          const active = isActive(item.path);
          return (
            <Link
              to={item.path}
              key={item.path}
              aria-label={item.label}
              className="flex flex-col items-center justify-center py-1 px-1 flex-1 min-w-0"
            >
              <div
                className={`relative px-3 py-1 rounded-xl transition-colors ${
                  active ? "text-primary" : "text-ink-muted"
                }`}
              >
                {active && (
                  <m.div
                    layoutId="activeMobileNav"
                    className="absolute inset-0 bg-primary/16 rounded-xl"
                    initial={false}
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
                <item.icon size={21} className="relative z-10" />
              </div>
              <span
                className={`text-[10px] mt-0.5 font-semibold truncate ${
                  active ? "text-primary" : "text-ink-subtle"
                }`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </>
  );
};

export default React.memo(Sidebar);
