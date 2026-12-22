import React, { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { LazyMotion, domAnimation, m, AnimatePresence } from "framer-motion";
import { usePlayerState, usePlayerDispatch } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import api from "../services/apiClient";
import offlineDownloads from "../services/offlineDownloads";
import { settingsManager, BG_VISUALIZER_OPTIONS } from "../services/settingsManager";
import { createPointerSheenHandler } from "../utils/pointerSheen";
import { rubberBand, EASE_OUT_BEZIER, EASE_DRAWER_BEZIER, EASE_EXIT_BEZIER } from "../utils/motion";
import FullScreenProgressBar from "./FullScreenProgressBar";
import LyricsPanel from "./LyricsPanel";
import AppleMusicBackground from "./AppleMusicBackground";
import EqualizerPanel from "./EqualizerPanel";
import SafeImage from "./SafeImage";
import AudioOutputPicker from "./AudioOutputPicker";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import SortableFullScreenQueueItem from "./SortableFullScreenQueueItem";
import {
  MdShuffle,
  MdRepeat,
  MdRepeatOne,
  MdKeyboardArrowDown,
  MdSkipNext,
  MdSkipPrevious,
  MdOutlineLyrics,
  MdBookmarkBorder,
  MdDeleteSweep,
  MdDownloadForOffline,
  MdOfflinePin,
  MdEqualizer,
  MdClose,
  MdMoreVert,
  MdQueueMusic,
  MdPerson,
  MdFavorite,
  MdFavoriteBorder,
  MdFormatQuote,
  MdChevronRight,
  MdExpandMore,
  MdCheck,
  MdGradient,
} from "react-icons/md";
import { FaPlay, FaPause } from "react-icons/fa6";

const FullScreenPlayer = ({ isVisible, onClose }) => {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const {
    queue,
    isPlaying,
    isCommandOpen,
    isShortcutsOpen,
    currentSong,
    currentSongIndex,
    shuffle,
    repeat,
    favorites,
  } = usePlayerState();

  const {
    togglePlayPause,
    playSong,
    cleanTitle,
    playNextSong,
    playPreviousSong,
    toggleShuffle,
    toggleRepeat,
    reorderQueue,
    removeFromQueue,
    clearQueue,
    toggleFavorite,
    createPlaylist,
  } = usePlayerDispatch();

  const [downloadSnapshot, setDownloadSnapshot] = useState(() => offlineDownloads.getSnapshot());
  useEffect(() => {
    return offlineDownloads.subscribe(setDownloadSnapshot);
  }, []);

  // Desktop tab state: "queue" | "lyrics" (Default to Up Next per user request)
  const [activeTab, setActiveTab] = useState("queue");

  // YouTube Music style mobile bottom sheet state
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileSheetTab, setMobileSheetTab] = useState("queue"); // "queue" | "lyrics"
  const [queueFilter, setQueueFilter] = useState("all");
  const [eqOpen, setEqOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [bgMenuOpen, setBgMenuOpen] = useState(false);
  const [outputMenuOpen, setOutputMenuOpen] = useState(false);
  const [isGestureDragging, setIsGestureDragging] = useState(false);
  const [bgVisualizer, setBgVisualizer] = useState(() => settingsManager.getSettings().bgVisualizer);
  const swipeStartRef = useRef(null);
  const dragLayerRef = useRef(null);
  const handlePointerMove = useMemo(() => createPointerSheenHandler(), []);

  useEffect(() => {
    if (!actionsMenuOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === "Escape") {
        setActionsMenuOpen(false);
        setBgMenuOpen(false);
        setOutputMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [actionsMenuOpen]);

  const closeActionsMenu = () => {
    setActionsMenuOpen(false);
    setBgMenuOpen(false);
    setOutputMenuOpen(false);
  };

  const activeBgOption =
    BG_VISUALIZER_OPTIONS.find((opt) => opt.id === bgVisualizer) || BG_VISUALIZER_OPTIONS[0];

  useEffect(() => {
    return settingsManager.subscribe((s) => setBgVisualizer(s.bgVisualizer));
  }, []);

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const handleHeaderTouchStart = (e) => {
    if (e.touches.length !== 1 || mobileSheetOpen || eqOpen || actionsMenuOpen) return;
    const isHeader = Boolean(e.target.closest("[data-fs-drag-handle]"));
    swipeStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      t: performance.now(),
      isHeader,
      axis: null,
    };
  };

  const handleHeaderTouchMove = (e) => {
    const start = swipeStartRef.current;
    if (!start || e.touches.length !== 1 || mobileSheetOpen || eqOpen || actionsMenuOpen) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;

    if (!start.axis) {
      if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
      start.axis = dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.15 ? "y" : "cancel";
      if (start.axis === "y") setIsGestureDragging(true);
    }

    if (start.axis === "y" && dragLayerRef.current) {
      const offset = dy >= 0 ? dy : rubberBand(dy * 0.2, 24);
      dragLayerRef.current.style.transition = "none";
      dragLayerRef.current.style.transform = `translate3d(0, ${offset}px, 0)`;
      dragLayerRef.current.style.opacity = dy >= 0 ? String(Math.max(0.55, 1 - dy / 420)) : "1";
    }
  };

  const resetSheetDrag = () => {
    if (dragLayerRef.current) {
      dragLayerRef.current.style.transition =
        "transform var(--dur-base) var(--ease-drawer), opacity var(--dur-fast) ease";
      dragLayerRef.current.style.transform = "translate3d(0, 0, 0)";
      dragLayerRef.current.style.opacity = "1";
    }
    setIsGestureDragging(false);
  };

  const handleHeaderTouchEnd = (e) => {
    const start = swipeStartRef.current;
    if (!start || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    const elapsed = Math.max(1, performance.now() - start.t);
    const vy = dy / elapsed;
    swipeStartRef.current = null;

    if (
      start.axis === "y" &&
      (dy > 105 || (vy > 0.15 && dy > 36)) &&
      Math.abs(dy) > Math.abs(dx) * 1.2 &&
      !mobileSheetOpen &&
      !eqOpen &&
      !actionsMenuOpen
    ) {
      setIsGestureDragging(false);
      onClose();
    } else {
      resetSheetDrag();
    }
  };

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 200,
        tolerance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = queue.findIndex((item) => item.id === active.id);
      const newIndex = queue.findIndex((item) => item.id === over.id);
      if (oldIndex !== -1 && newIndex !== -1) {
        const newQueue = arrayMove(queue, oldIndex, newIndex);
        reorderQueue(newQueue);
      }
    }
  };

  const isFav = favorites?.some((f) => f.id === currentSong?.id);
  const currentDownloadState = currentSong?.id
    ? (() => {
      const isDone = downloadSnapshot.downloads?.some((d) => String(d.id) === String(currentSong.id));
      const activeEntry = downloadSnapshot.active?.find((a) => String(a.id) === String(currentSong.id));
      if (activeEntry) return { status: "downloading", progress: activeEntry.progress };
      if (isDone) return { status: "downloaded", progress: 100 };
      return { status: "idle", progress: 0 };
    })()
    : { status: "idle", progress: 0 };

  const handleToggleDownload = async () => {
    if (!currentSong?.id || !currentSong?.url) return;
    if (currentDownloadState.status === "downloaded") {
      await offlineDownloads.removeDownload(currentSong.id);
      addToast("Removed from offline downloads", "info");
    } else if (currentDownloadState.status === "downloading") {
      offlineDownloads.cancelDownload(currentSong.id);
      addToast("Download cancelled", "info");
    } else {
      try {
        addToast(`Downloading "${cleanTitle(currentSong.title)}"...`, "info");
        await offlineDownloads.downloadTrack(currentSong);
        addToast("Saved for offline playback", "success");
      } catch (err) {
        addToast(`Download failed: ${err.message}`, "error");
      }
    }
  };

  const handleGoToArtist = async () => {
    if (!currentSong?.artist || currentSong.artist === "RhythmBox" || currentSong.artist === "Unknown Artist") return;
    if (currentSong.artistId) {
      onClose?.();
      navigate(`/artist/${currentSong.artistId}`);
      return;
    }
    try {
      const resolved = await api.resolveArtistByName(currentSong.artist);
      if (resolved?.id) {
        onClose?.();
        navigate(`/artist/${resolved.id}`, { state: { artist: resolved } });
      } else {
        addToast("Artist page not available for this track", "info");
      }
    } catch {
      addToast("Could not load artist details", "error");
    }
  };

  const handleSaveQueue = () => {
    if (!queue || queue.length === 0) return;
    const label = `Queue Mix ${new Date().toLocaleDateString()}`;
    createPlaylist(label, queue);
  };

  const handleOpenSheetOrTab = (tab) => {
    if (typeof window !== "undefined" && window.innerWidth >= 768) {
      setActiveTab(tab);
    } else {
      setMobileSheetTab(tab);
      setMobileSheetOpen(true);
    }
  };

  return (
    <LazyMotion features={domAnimation}>
      <AnimatePresence>
        {isVisible && (
          <m.div
            ref={dragLayerRef}
            data-theme="obsidian"
            initial={{ opacity: 0, transform: "translate3d(0, 100%, 0)" }}
            animate={{ opacity: 1, transform: "translate3d(0, 0, 0)" }}
            exit={{
              opacity: 0,
              transform: "translate3d(0, 100%, 0)",
              transition: { duration: prefersReducedMotion ? 0.08 : 0.22, ease: EASE_EXIT_BEZIER },
            }}
            transition={{ duration: prefersReducedMotion ? 0.16 : 0.32, ease: EASE_DRAWER_BEZIER }}
            onTouchStart={handleHeaderTouchStart}
            onTouchMove={handleHeaderTouchMove}
            onTouchEnd={handleHeaderTouchEnd}
            onTouchCancel={resetSheetDrag}
            className={`fixed inset-x-0 top-0 h-[100dvh] z-[70] bg-[#09090B] text-white select-none overflow-hidden ${
              isGestureDragging ? "rb-will-change" : ""
            }`}
          >
            {/* Dynamic Fullscreen Background Engine */}
            {bgVisualizer !== "minimal-dark" && (
              <AppleMusicBackground
                currentSong={currentSong}
                isPlaying={isPlaying}
                isOverlayOpen={eqOpen || isCommandOpen || isShortcutsOpen || isGestureDragging}
                mode={prefersReducedMotion ? "static-ambient" : bgVisualizer}
              />
            )}

            {/* Content Container */}
            <div className="relative z-10 h-full flex flex-col justify-between">
              {/* Floating Full-Bleed Mobile Header / Static Desktop Header */}
              <div
                data-fs-drag-handle="true"
                className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-8 bg-gradient-to-b from-black/55 via-black/20 to-transparent md:static md:px-8 md:py-3.5 md:bg-none flex-shrink-0 touch-none"
              >
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Minimize full screen player"
                  onPointerMove={handlePointerMove}
                  className="rb-fs-pill rb-glass-pill rb-pointer-glass rb-pill-refract w-11 h-11 rounded-full flex items-center justify-center text-white cursor-pointer flex-shrink-0"
                >
                  <MdKeyboardArrowDown size={25} />
                </button>

                <div className="flex flex-col items-center min-w-0 px-3 text-center drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
                  <span className="text-[11px] font-bold tracking-[0.14em] uppercase text-white/95">
                    Now Playing
                  </span>
                  <span className="text-xs text-white/75 truncate max-w-[190px] sm:max-w-[280px] mt-0.5">
                    {cleanTitle(currentSong?.album) || "RhythmBox"}
                  </span>
                </div>

                <div className="relative flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActionsMenuOpen((prev) => {
                        const next = !prev;
                        if (!next) {
                          setBgMenuOpen(false);
                          setOutputMenuOpen(false);
                        }
                        return next;
                      });
                    }}
                    aria-label="Player options menu"
                    aria-expanded={actionsMenuOpen}
                    onPointerMove={handlePointerMove}
                    className="rb-fs-pill rb-glass-pill rb-pointer-glass rb-pill-refract w-11 h-11 rounded-full flex items-center justify-center text-white cursor-pointer"
                  >
                    <MdMoreVert size={22} />
                  </button>

                  {actionsMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={closeActionsMenu}
                      />
                      <div className="absolute right-0 mt-2 w-[min(18rem,calc(100vw-2rem))] max-h-[min(72dvh,520px)] overflow-y-auto rounded-2xl rb-dock bg-[#16161C]/95 border border-white/15 shadow-2xl p-1.5 z-50 text-sm">
                        {/* Collapsible Background Style Dropdown */}
                        <div>
                          <button
                            type="button"
                            onClick={() => {
                              setBgMenuOpen((prev) => !prev);
                              setOutputMenuOpen(false);
                            }}
                            aria-expanded={bgMenuOpen}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-white/90 hover:bg-white/10 transition-colors text-left cursor-pointer min-h-[40px]"
                          >
                            <span className="flex items-center gap-3 min-w-0">
                              <MdGradient size={18} className="text-primary flex-shrink-0" />
                              <span className="truncate">Background Style</span>
                            </span>
                            <span className="flex items-center gap-1 text-[11px] text-white/55 flex-shrink-0 max-w-[108px]">
                              <span className="truncate">{activeBgOption?.shortLabel}</span>
                              <MdExpandMore
                                size={18}
                                className={`flex-shrink-0 transition-transform duration-200 ${
                                  bgMenuOpen ? "rotate-180" : ""
                                }`}
                              />
                            </span>
                          </button>

                          {bgMenuOpen && (
                            <div className="mt-1 mb-1.5 mx-1 p-1.5 rounded-xl bg-white/[0.06] border border-white/10 space-y-0.5">
                              {BG_VISUALIZER_OPTIONS.map((opt) => {
                                const isSelected = bgVisualizer === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => {
                                      settingsManager.setSetting("bgVisualizer", opt.id);
                                      addToast(`${opt.shortLabel} active`, "info");
                                      setBgMenuOpen(false);
                                    }}
                                    aria-pressed={isSelected}
                                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer min-h-[34px] ${
                                      isSelected
                                        ? "bg-primary/20 text-primary font-semibold"
                                        : "text-white/90 hover:bg-white/10"
                                    }`}
                                  >
                                    <span className="min-w-0">
                                      <span className="block truncate">{opt.shortLabel}</span>
                                      <span
                                        className={`block text-[10px] truncate ${
                                          isSelected ? "text-primary/80" : "text-white/50"
                                        }`}
                                      >
                                        {opt.badge}
                                      </span>
                                    </span>
                                    {isSelected && (
                                      <MdCheck size={15} className="flex-shrink-0 text-primary" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Collapsible Audio Output Picker (hidden when unsupported) */}
                        <AudioOutputPicker
                          variant="menu"
                          darkOverlay
                          expanded={outputMenuOpen}
                          onToggle={() => {
                            setOutputMenuOpen((prev) => !prev);
                            setBgMenuOpen(false);
                          }}
                          onSelect={closeActionsMenu}
                        />

                        <div className="my-1 border-t border-white/10" />

                        <button
                          type="button"
                          onClick={() => {
                            closeActionsMenu();
                            setEqOpen(true);
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-white/90 hover:bg-white/10 transition-colors text-left cursor-pointer min-h-[40px]"
                        >
                          <MdEqualizer size={18} className="text-primary" />
                          <span>Sound Equalizer</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            closeActionsMenu();
                            handleToggleDownload();
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-white/90 hover:bg-white/10 transition-colors text-left cursor-pointer min-h-[40px]"
                        >
                          {currentDownloadState.status === "downloaded" ? (
                            <MdOfflinePin size={18} className="text-primary" />
                          ) : (
                            <MdDownloadForOffline size={18} className="text-white/75" />
                          )}
                          <span>
                            {currentDownloadState.status === "downloaded"
                              ? "Downloaded Offline"
                              : currentDownloadState.status === "downloading"
                              ? `Downloading (${currentDownloadState.progress}%)`
                              : "Download Offline"}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            closeActionsMenu();
                            handleGoToArtist();
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-white/90 hover:bg-white/10 transition-colors text-left cursor-pointer min-h-[40px]"
                        >
                          <MdPerson size={18} className="text-white/75" />
                          <span>Go to Artist</span>
                        </button>

                        {queue.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              closeActionsMenu();
                              handleSaveQueue();
                            }}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-white/90 hover:bg-white/10 transition-colors text-left cursor-pointer min-h-[40px]"
                          >
                            <MdBookmarkBorder size={18} className="text-white/75" />
                            <span>Save Queue as Playlist</span>
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Quick Equalizer Modal Inside Fullscreen Player */}
              <AnimatePresence>
                {eqOpen && (
                  <m.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setEqOpen(false)}
                    className="fixed inset-0 z-50 bg-black/60 rb-modal-backdrop flex items-center justify-center p-4"
                  >
                    <m.div
                      initial={{ opacity: 0, transform: "translate3d(0, 12px, 0) scale(0.96)" }}
                      animate={{ opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }}
                      exit={{
                        opacity: 0,
                        transform: "translate3d(0, 8px, 0) scale(0.96)",
                        transition: { duration: 0.14, ease: EASE_EXIT_BEZIER },
                      }}
                      transition={{ duration: 0.2, ease: EASE_OUT_BEZIER }}
                      onClick={(e) => e.stopPropagation()}
                      className="w-full max-w-lg rounded-3xl bg-[#121216]/95 border border-white/15 p-4 sm:p-5 shadow-2xl space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-white flex items-center gap-2">
                          <MdEqualizer size={18} className="text-primary" />
                          Sound Equalizer
                        </span>
                        <button
                          type="button"
                          onClick={() => setEqOpen(false)}
                          aria-label="Close Equalizer"
                          className="p-1.5 rounded-full bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white transition-colors cursor-pointer"
                        >
                          <MdClose size={18} />
                        </button>
                      </div>
                      <EqualizerPanel compact />
                    </m.div>
                  </m.div>
                )}
              </AnimatePresence>

              {/* Main Middle Content Area */}
              <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
                {/* Left Section (Full-bleed hero artwork on mobile; compact centered column on desktop) */}
                <div className="flex flex-col w-full md:w-[48%] h-full md:justify-center md:px-10 md:py-4 overflow-y-auto no-scrollbar">
                  <div className="w-full h-full md:h-auto flex flex-col md:items-center md:my-auto">
                    {/* Mobile Edge-to-Edge Bleeding Artwork with Smooth Bottom Dissolve */}
                    <div className="md:hidden relative w-full flex-1 min-h-[240px] overflow-hidden flex-shrink-0">
                      <div
                        className="w-full h-full"
                        style={{
                          WebkitMaskImage:
                            "linear-gradient(to bottom, #000 54%, rgba(0,0,0,0.65) 78%, transparent 100%)",
                          maskImage:
                            "linear-gradient(to bottom, #000 54%, rgba(0,0,0,0.65) 78%, transparent 100%)",
                        }}
                      >
                        <SafeImage
                          src={currentSong?.image}
                          alt={cleanTitle(currentSong?.title) || "Song art"}
                          width="540"
                          height="540"
                          iconSize={64}
                          decoding="async"
                          className="w-full h-full object-cover object-center"
                        />
                      </div>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#09090B]/70 via-[#09090B]/25 to-transparent"
                      />
                    </div>

                    {/* Desktop Boxed Album Art (subtle scale transition between paused & playing) */}
                    <div className="hidden md:flex items-center justify-center mb-5 lg:mb-6 flex-shrink-0 w-full">
                      <div className="w-[min(35vw,39vh,330px)] aspect-square relative flex items-center justify-center">
                        <div
                          className="relative z-10 w-full h-full rounded-2xl overflow-hidden shadow-[0_24px_56px_rgba(0,0,0,0.68)] bg-white/5 border border-white/15 transition-transform duration-[var(--dur-slow)] ease-[var(--ease-spring)]"
                          style={{ transform: isPlaying ? "scale(1)" : "scale(0.94)" }}
                        >
                          <SafeImage
                            src={currentSong?.image}
                            alt={cleanTitle(currentSong?.title) || "Song art"}
                            width="360"
                            height="360"
                            iconSize={56}
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Bottom Control Cluster */}
                    <div className="w-full px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] -mt-10 md:mt-0 md:px-0 md:pb-0 md:max-w-[390px] space-y-3 md:space-y-4 flex-shrink-0 relative z-20">
                      {/* Song Info + Circular Glass Actions (Favorite & Mobile Lyrics) */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <h1 className="text-[21px] sm:text-xl lg:text-2xl font-display font-bold text-white truncate tracking-tight leading-tight">
                            {cleanTitle(currentSong?.title) || "No song playing"}
                          </h1>
                          <button
                            type="button"
                            onClick={handleGoToArtist}
                            className="text-sm sm:text-base text-white/75 hover:text-white hover:underline truncate mt-0.5 block max-w-full text-left cursor-pointer"
                          >
                            {currentSong?.artist || "RhythmBox"}
                          </button>
                        </div>

                        <div className="flex items-center gap-2.5 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleFavorite(currentSong)}
                            aria-label={isFav ? "Remove from favorites" : "Add to favorites"}
                            onPointerMove={handlePointerMove}
                            className={`rb-fs-pill rb-glass-pill rb-pointer-glass rb-pill-refract w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 cursor-pointer ${
                              isFav ? "rb-fs-pill-fav" : "text-white"
                            }`}
                          >
                            <span className="rb-icon-swap">
                              {isFav ? <MdFavorite size={20} /> : <MdFavoriteBorder size={20} />}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenSheetOrTab("lyrics")}
                            aria-label="Open Lyrics"
                            title="Lyrics"
                            onPointerMove={handlePointerMove}
                            className={`md:hidden rb-fs-pill rb-glass-pill rb-pointer-glass rb-pill-refract w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 cursor-pointer ${
                              activeTab === "lyrics" && !mobileSheetOpen
                                ? "rb-fs-pill-active"
                                : "text-white"
                            }`}
                          >
                            <MdFormatQuote size={21} />
                          </button>
                        </div>
                      </div>

                      {/* Scrubber Progress Bar */}
                      <FullScreenProgressBar />

                      {/* Subtle Centered Equalizer / Audio Quick Button (Mobile Reference) */}
                      <div className="md:hidden flex justify-center -my-0.5">
                        <button
                          type="button"
                          onClick={() => setEqOpen(true)}
                          aria-label="Open Sound Equalizer"
                          className="min-h-[24px] inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold text-white/75 hover:text-white transition-colors cursor-pointer"
                        >
                          <MdEqualizer size={13} />
                          <span>Audio</span>
                          <MdChevronRight size={13} />
                        </button>
                      </div>

                      {/* Primary Transport Row: [ Prev ]  [ ▶ Play / Pause ]  [ Next ] */}
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={playPreviousSong}
                          aria-label="Previous song"
                          onPointerMove={handlePointerMove}
                          className="rb-fs-pill rb-glass-pill rb-pointer-glass w-13 h-13 rounded-full flex items-center justify-center text-white cursor-pointer flex-shrink-0"
                        >
                          <MdSkipPrevious size={25} />
                        </button>

                        <button
                          type="button"
                          onClick={togglePlayPause}
                          aria-label={isPlaying ? "Pause" : "Play"}
                          onPointerMove={handlePointerMove}
                          className="rb-fs-pill rb-fs-pill-primary rb-glass-pill rb-pointer-glass flex-1 h-13 rounded-full flex items-center justify-center text-base font-bold text-white cursor-pointer"
                        >
                          <span className="rb-icon-swap inline-flex items-center gap-2.5">
                            {isPlaying ? (
                              <>
                                <FaPause size={16} />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <FaPlay size={15} className="ml-0.5" />
                                <span>Play</span>
                              </>
                            )}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={playNextSong}
                          aria-label="Next song"
                          onPointerMove={handlePointerMove}
                          className="rb-fs-pill rb-glass-pill rb-pointer-glass w-13 h-13 rounded-full flex items-center justify-center text-white cursor-pointer flex-shrink-0"
                        >
                          <MdSkipNext size={25} />
                        </button>
                      </div>

                      {/* Bottom Utility Row: [ Shuffle ]  [ Queue (mobile) ]  [ Repeat ] */}
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={toggleShuffle}
                          aria-label="Toggle shuffle"
                          onPointerMove={handlePointerMove}
                          className={`rb-fs-pill rb-glass-pill rb-pointer-glass flex-1 h-12 md:h-11 rounded-2xl flex items-center justify-center cursor-pointer ${
                            shuffle ? "rb-fs-pill-active" : "text-white/90"
                          }`}
                        >
                          <MdShuffle size={19} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenSheetOrTab("queue")}
                          aria-label="Open Queue"
                          title="Up Next Queue"
                          onPointerMove={handlePointerMove}
                          className="md:hidden rb-fs-pill rb-glass-pill rb-pointer-glass flex-1 h-12 rounded-2xl flex items-center justify-center text-white/90 cursor-pointer"
                        >
                          <MdQueueMusic size={21} />
                        </button>

                        <button
                          type="button"
                          onClick={toggleRepeat}
                          aria-label="Toggle repeat"
                          onPointerMove={handlePointerMove}
                          className={`rb-fs-pill rb-glass-pill rb-pointer-glass flex-1 h-12 md:h-11 rounded-2xl flex items-center justify-center cursor-pointer ${
                            repeat > 0 ? "rb-fs-pill-active" : "text-white/90"
                          }`}
                        >
                          {repeat === 2 ? <MdRepeatOne size={19} /> : <MdRepeat size={19} />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Desktop Right Column: Up Next vs Lyrics Tab Section */}
                <div className="hidden md:flex flex-1 flex-col md:w-[52%] px-6 md:px-10 py-4 min-h-0 overflow-hidden">
                  {/* Segmented Tab Switcher */}
                  <div className="pb-3 flex items-center justify-between border-b border-white/10 flex-shrink-0">
                    <div
                      onPointerMove={handlePointerMove}
                      className="rb-fs-pill rb-glass-pill rb-pointer-glass rb-pill-refract flex items-center gap-1.5 p-1 rounded-2xl"
                    >
                      <button
                        onClick={() => setActiveTab("queue")}
                        className={`px-4 py-1.5 rounded-xl text-sm font-semibold transition-colors duration-200 outline-none focus:outline-none ${activeTab === "queue"
                            ? "bg-white text-black shadow-md"
                            : "text-gray-300 hover:text-white"
                          }`}
                      >
                        Up Next ({queue.length})
                      </button>
                      <button
                        onClick={() => setActiveTab("lyrics")}
                        className={`px-4 py-1.5 rounded-xl text-sm font-semibold transition-colors duration-200 flex items-center gap-1.5 outline-none focus:outline-none ${activeTab === "lyrics"
                            ? "bg-white text-black shadow-md"
                            : "text-gray-300 hover:text-white"
                          }`}
                      >
                        <MdOutlineLyrics size={16} />
                        Lyrics
                      </button>
                    </div>

                    {activeTab === "queue" && queue.length > 0 && (
                      <button
                        type="button"
                        onClick={clearQueue}
                        aria-label="Clear queue"
                        onPointerMove={handlePointerMove}
                        className="rb-fs-pill rb-glass-pill rb-pointer-glass flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-gray-200 hover:text-red-300 transition-colors cursor-pointer"
                      >
                        <MdDeleteSweep size={16} />
                        Clear
                      </button>
                    )}
                  </div>

                  {/* Desktop Right Body */}
                  {activeTab === "lyrics" ? (
                    <div className="flex-1 overflow-hidden flex flex-col min-h-0 relative">
                      <LyricsPanel
                        currentSong={currentSong}
                        isCompact={false}
                        isActiveView={isVisible && activeTab === "lyrics"}
                      />
                    </div>
                  ) : (
                    <div className="flex-1 overflow-y-auto pt-2 pb-20 custom-scrollbar">
                      <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={handleDragEnd}
                      >
                        <SortableContext
                          items={queue.map((item) => item.id)}
                          strategy={verticalListSortingStrategy}
                        >
                          <div className="space-y-2">
                            {queue?.length > 0 ? (
                              queue.map((song, index) => {
                                const isCurrent =
                                  currentSong?.id === song.id && currentSongIndex === index;
                                return (
                                  <SortableFullScreenQueueItem
                                    key={song.id}
                                    song={song}
                                    index={index}
                                    isCurrent={isCurrent}
                                    playSong={playSong}
                                    cleanTitle={cleanTitle}
                                    onRemove={removeFromQueue}
                                  />
                                );
                              })
                            ) : (
                              <div className="text-center py-12 text-gray-500">
                                <p>Queue is empty</p>
                              </div>
                            )}
                          </div>
                        </SortableContext>
                      </DndContext>
                    </div>
                  )}
                </div>
              </div>

              {/* MOBILE EXPANDED FULL-SCREEN SLIDING BOTTOM SHEET */}
              <AnimatePresence>
                {mobileSheetOpen && (
                  <m.div
                    initial={{ transform: "translate3d(0, 100%, 0)" }}
                    animate={{ transform: "translate3d(0, 0, 0)" }}
                    exit={{
                      transform: "translate3d(0, 100%, 0)",
                      transition: { duration: 0.2, ease: EASE_EXIT_BEZIER },
                    }}
                    transition={{ duration: 0.3, ease: EASE_DRAWER_BEZIER }}
                    className="md:hidden fixed inset-0 z-50 bg-[#0B0B0E]/92 flex flex-col overflow-hidden"
                  >
                    {/* Top Mini Player Bar on Expanded Sheet */}
                    <div
                      onClick={() => setMobileSheetOpen(false)}
                      className="relative z-10 p-3 bg-white/5 border-b border-white/10 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setMobileSheetOpen(false);
                        }}
                        className="p-1 rounded-full text-gray-400 hover:text-white outline-none focus:outline-none"
                        aria-label="Collapse sheet"
                      >
                        <MdKeyboardArrowDown size={26} />
                      </button>

                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <SafeImage
                          src={currentSong?.image}
                          alt="Now Playing Thumbnail"
                          iconSize={16}
                          className="w-10 h-10 rounded-lg object-cover flex-shrink-0 bg-white/5 shadow-md"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-white truncate">
                            {cleanTitle(currentSong?.title) || "No song"}
                          </p>
                          <p className="text-[11px] text-gray-400 truncate">
                            {currentSong?.artist || "RhythmBox"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={togglePlayPause}
                          className="p-2 rounded-full text-white hover:bg-white/10 outline-none focus:outline-none"
                          aria-label={isPlaying ? "Pause" : "Play"}
                        >
                          {isPlaying ? <FaPause size={14} /> : <FaPlay size={14} className="pl-0.5" />}
                        </button>
                        <button
                          onClick={playNextSong}
                          className="p-2 rounded-full text-white hover:bg-white/10 outline-none focus:outline-none"
                          aria-label="Next song"
                        >
                          <MdSkipNext size={22} />
                        </button>
                      </div>
                    </div>

                    {/* Sleek Segmented Pill Tabs (Up Next | Lyrics) */}
                    <div className="relative z-10 flex items-center justify-center py-2 px-4 border-b border-white/10 bg-black/30 flex-shrink-0">
                      <div className="rb-glass-pill rb-pill-refract inline-flex items-center bg-white/12 p-1 rounded-full border border-white/15 shadow-inner">
                        <button
                          type="button"
                          onClick={() => setMobileSheetTab("queue")}
                          className={`px-5 py-1.5 rounded-full text-xs uppercase tracking-wider font-bold transition-colors duration-[var(--dur-fast)] outline-none focus:outline-none ${mobileSheetTab === "queue"
                              ? "bg-white text-black shadow-md"
                              : "text-white/60 hover:text-white"
                            }`}
                        >
                          Up next ({queue.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMobileSheetTab("lyrics")}
                          className={`px-5 py-1.5 rounded-full text-xs uppercase tracking-wider font-bold transition-colors duration-[var(--dur-fast)] flex items-center gap-1.5 outline-none focus:outline-none ${mobileSheetTab === "lyrics"
                              ? "bg-white text-black shadow-md"
                              : "text-white/60 hover:text-white"
                            }`}
                        >
                          <MdOutlineLyrics size={14} />
                          Lyrics
                        </button>
                      </div>
                    </div>

                    {/* Sheet Body Content */}
                    <div className="relative z-10 flex-1 overflow-hidden flex flex-col min-h-0 bg-transparent">
                      {mobileSheetTab === "lyrics" ? (
                        <div className="flex-1 overflow-hidden flex flex-col min-h-0 relative p-2">
                          <LyricsPanel
                            currentSong={currentSong}
                            isCompact={false}
                            isActiveView={isVisible && mobileSheetOpen && mobileSheetTab === "lyrics"}
                          />
                        </div>
                      ) : (
                        <div className="flex-1 overflow-y-auto px-4 py-3 custom-scrollbar">
                          {/* Queue Header & Filters (YouTube Music Style) */}
                          <div className="pb-3 border-b border-white/5 space-y-3">
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="text-[11px] uppercase tracking-wider text-gray-400 font-semibold">Playing from</p>
                                <p className="text-sm font-bold text-white">Queue ({queue.length} songs)</p>
                              </div>
                              <div className="flex items-center gap-2">
                                {queue.length > 0 && (
                                  <button
                                    onClick={clearQueue}
                                    className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-red-500/20 text-gray-200 hover:text-red-300 text-xs font-semibold transition-colors cursor-pointer"
                                  >
                                    <MdDeleteSweep size={15} /> Clear
                                  </button>
                                )}
                                <button
                                  onClick={handleSaveQueue}
                                  className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 text-white text-xs font-semibold hover:bg-white/15 cursor-pointer"
                                >
                                  <MdBookmarkBorder size={16} /> Save
                                </button>
                              </div>
                            </div>

                            {/* Quick Filter Chips */}
                            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                              {["all", "familiar", "popular", "discover"].map((chip) => (
                                <button
                                  key={chip}
                                  onClick={() => setQueueFilter(chip)}
                                  className={`px-3 py-1 rounded-full text-xs font-semibold capitalize whitespace-nowrap transition-colors ${queueFilter === chip
                                      ? "bg-white text-black"
                                      : "bg-white/10 text-gray-300 hover:bg-white/15"
                                    }`}
                                >
                                  {chip}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Queue Song Items */}
                          <DndContext
                            sensors={sensors}
                            collisionDetection={closestCenter}
                            onDragEnd={handleDragEnd}
                          >
                            <SortableContext
                              items={queue.map((item) => item.id)}
                              strategy={verticalListSortingStrategy}
                            >
                              <div className="space-y-2 pt-3 pb-24">
                                {queue?.length > 0 ? (
                                  queue.map((song, index) => {
                                    const isCurrent =
                                      currentSong?.id === song.id && currentSongIndex === index;
                                    return (
                                      <SortableFullScreenQueueItem
                                        key={song.id}
                                        song={song}
                                        index={index}
                                        isCurrent={isCurrent}
                                        playSong={playSong}
                                        cleanTitle={cleanTitle}
                                        onRemove={removeFromQueue}
                                      />
                                    );
                                  })
                                ) : (
                                  <div className="text-center py-12 text-gray-500">
                                    <p>Queue is empty</p>
                                  </div>
                                )}
                              </div>
                            </SortableContext>
                          </DndContext>
                        </div>
                      )}
                    </div>
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </LazyMotion>
  );
};

export default React.memo(FullScreenPlayer);
