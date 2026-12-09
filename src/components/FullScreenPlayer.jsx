import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { LazyMotion, domAnimation, m, AnimatePresence } from "framer-motion";
import { usePlayerState, usePlayerDispatch } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import api from "../services/apiClient";
import offlineDownloads from "../services/offlineDownloads";
import { settingsManager, BG_VISUALIZER_OPTIONS } from "../services/settingsManager";
import FullScreenProgressBar from "./FullScreenProgressBar";
import LyricsPanel from "./LyricsPanel";
import AppleMusicBackground from "./AppleMusicBackground";
import EqualizerPanel from "./EqualizerPanel";
import SafeImage from "./SafeImage";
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
} from "react-icons/md";
import { FaPlay, FaPause } from "react-icons/fa6";

const FullScreenPlayer = ({ isVisible, onClose }) => {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const {
    queue,
    isPlaying,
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
  const [bgVisualizer, setBgVisualizer] = useState(() => settingsManager.getSettings().bgVisualizer);
  const swipeStartRef = useRef(null);

  useEffect(() => {
    return settingsManager.subscribe((s) => setBgVisualizer(s.bgVisualizer));
  }, []);

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const handleHeaderTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    swipeStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleHeaderTouchEnd = (e) => {
    if (!swipeStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - swipeStartRef.current.x;
    const dy = e.changedTouches[0].clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;
    if (dy > 75 && Math.abs(dy) > Math.abs(dx) * 1.4 && !mobileSheetOpen && !eqOpen && !actionsMenuOpen) {
      onClose();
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
            data-theme="obsidian"
            initial={{ opacity: 0, y: "100%" }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: "100%" }}
            transition={{ duration: 0.3, ease: "circOut" }}
            onTouchStart={handleHeaderTouchStart}
            onTouchEnd={handleHeaderTouchEnd}
            className="fixed inset-0 z-[70] bg-[#09090B] text-white select-none overflow-hidden"
          >
            {/* Dynamic Fullscreen Background Engine */}
            {bgVisualizer !== "minimal-dark" && (
              <AppleMusicBackground
                currentSong={currentSong}
                isPlaying={isPlaying}
                mode={prefersReducedMotion ? "static-ambient" : bgVisualizer}
              />
            )}

            {/* Content Container */}
            <div className="relative z-10 h-full flex flex-col justify-between">
              {/* Reference-Inspired Minimal Frosted Top Header */}
              <div className="flex items-center justify-between px-5 pt-4 pb-2 md:px-8 md:py-4 flex-shrink-0 relative z-30">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Minimize full screen player"
                  className="w-11 h-11 rounded-full bg-white/12 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer flex-shrink-0"
                >
                  <MdKeyboardArrowDown size={25} />
                </button>

                <div className="flex flex-col items-center min-w-0 px-3 text-center">
                  <span className="text-[11px] font-bold tracking-[0.14em] uppercase text-white/90">
                    Now Playing
                  </span>
                  <span className="text-xs text-white/65 truncate max-w-[190px] sm:max-w-[280px] mt-0.5">
                    {cleanTitle(currentSong?.album) || "RhythmBox"}
                  </span>
                </div>

                <div className="relative flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setActionsMenuOpen((prev) => !prev)}
                    aria-label="Player options menu"
                    aria-expanded={actionsMenuOpen}
                    className="w-11 h-11 rounded-full bg-white/12 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
                  >
                    <MdMoreVert size={22} />
                  </button>

                  {actionsMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setActionsMenuOpen(false)}
                      />
                      <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-[#16161C]/95 backdrop-blur-xl border border-white/15 shadow-2xl p-1.5 z-50 text-sm">
                        <div className="px-2.5 pt-2 pb-2.5 mb-1 border-b border-white/10">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-white/50 mb-1.5">
                            Background Style
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {BG_VISUALIZER_OPTIONS.map((opt) => {
                              const isSelected = bgVisualizer === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => {
                                    settingsManager.setSetting("bgVisualizer", opt.id);
                                    addToast(`${opt.shortLabel} active`, "info");
                                  }}
                                  aria-pressed={isSelected}
                                  className={`min-h-[26px] px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                                    isSelected
                                      ? "bg-primary text-on-primary shadow-sm"
                                      : "bg-white/10 text-white/80 hover:bg-white/16 hover:text-white"
                                  }`}
                                >
                                  {opt.shortLabel}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActionsMenuOpen(false);
                            setEqOpen(true);
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-white/90 hover:bg-white/10 transition-colors text-left cursor-pointer"
                        >
                          <MdEqualizer size={18} className="text-primary" />
                          <span>Sound Equalizer</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActionsMenuOpen(false);
                            handleToggleDownload();
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-white/90 hover:bg-white/10 transition-colors text-left cursor-pointer"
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
                            setActionsMenuOpen(false);
                            handleGoToArtist();
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-white/90 hover:bg-white/10 transition-colors text-left cursor-pointer"
                        >
                          <MdPerson size={18} className="text-white/75" />
                          <span>Go to Artist</span>
                        </button>

                        {queue.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setActionsMenuOpen(false);
                              handleSaveQueue();
                            }}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-white/90 hover:bg-white/10 transition-colors text-left cursor-pointer"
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
                    className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
                  >
                    <m.div
                      initial={{ opacity: 0, scale: 0.95, y: 12 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: 12 }}
                      transition={{ duration: 0.18 }}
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
                {/* Left Section (Reference-Inspired Mobile & Desktop Player Column) */}
                <div className="flex flex-col items-center justify-between md:justify-center px-6 md:px-10 pt-2 pb-6 md:py-6 w-full md:w-[48%] h-full overflow-hidden max-w-[430px] md:max-w-none mx-auto">
                  {/* Album Art (GPU-light elevation shadow without expensive 30px CSS cover blur) */}
                  <div className="relative flex items-center justify-center my-auto md:my-0 md:mb-7 flex-shrink-0 w-full">
                    <div
                      className="w-[76vw] max-w-[330px] md:w-80 md:h-80 aspect-square relative flex items-center justify-center"
                    >
                      <m.div
                        initial={{ scale: 0.94, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ delay: 0.1 }}
                        className="relative z-10 w-full h-full rounded-2xl overflow-hidden shadow-[0_24px_56px_rgba(0,0,0,0.68)] bg-white/5 border border-white/15"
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
                      </m.div>
                    </div>
                  </div>

                  {/* Bottom Control Cluster */}
                  <div className="w-full max-w-[360px] md:max-w-[400px] space-y-5 flex-shrink-0">
                    {/* Song Info + Favorite Heart Pill */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <h1 className="text-xl sm:text-2xl font-display font-bold text-white truncate tracking-tight">
                          {cleanTitle(currentSong?.title) || "No song playing"}
                        </h1>
                        <button
                          type="button"
                          onClick={handleGoToArtist}
                          className="text-sm sm:text-base text-white/70 hover:text-white hover:underline truncate mt-0.5 block max-w-full text-left cursor-pointer"
                        >
                          {currentSong?.artist || "RhythmBox"}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleFavorite(currentSong)}
                        aria-label={isFav ? "Remove from favorites" : "Add to favorites"}
                        className={`w-11 h-11 rounded-full border flex items-center justify-center flex-shrink-0 transition-all cursor-pointer ${
                          isFav
                            ? "bg-red-500/20 border-red-400/50 text-red-400"
                            : "bg-white/12 hover:bg-white/20 border-white/15 text-white"
                        }`}
                      >
                        {isFav ? <MdFavorite size={20} /> : <MdFavoriteBorder size={20} />}
                      </button>
                    </div>

                    {/* Scrubber Progress Bar */}
                    <FullScreenProgressBar />

                    {/* Primary Transport Row: [ Prev ]  [ ▶ Play / Pause ]  [ Next ] */}
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={playPreviousSong}
                        aria-label="Previous song"
                        className="w-14 h-14 rounded-full bg-white/12 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-transform active:scale-95 cursor-pointer flex-shrink-0"
                      >
                        <MdSkipPrevious size={26} />
                      </button>

                      <button
                        type="button"
                        onClick={togglePlayPause}
                        aria-label={isPlaying ? "Pause" : "Play"}
                        className="flex-1 h-14 rounded-full bg-white/16 hover:bg-white/24 border border-white/20 flex items-center justify-center gap-2.5 text-base font-bold text-white shadow-xl transition-transform active:scale-95 cursor-pointer"
                      >
                        {isPlaying ? (
                          <>
                            <FaPause size={17} />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <FaPlay size={16} className="ml-0.5" />
                            <span>Play</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={playNextSong}
                        aria-label="Next song"
                        className="w-14 h-14 rounded-full bg-white/12 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-transform active:scale-95 cursor-pointer flex-shrink-0"
                      >
                        <MdSkipNext size={26} />
                      </button>
                    </div>

                    {/* Bottom Utility Pill Row: [ Shuffle ]  [ Lyrics | Queue ]  [ Repeat ] */}
                    <div className="flex items-center gap-3 pb-safe">
                      <button
                        type="button"
                        onClick={toggleShuffle}
                        aria-label="Toggle shuffle"
                        className={`flex-1 h-12 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                          shuffle
                            ? "bg-primary/25 border-primary/50 text-primary"
                            : "bg-white/12 hover:bg-white/18 border-white/15 text-white/85"
                        }`}
                      >
                        <MdShuffle size={20} />
                      </button>

                      <div className="flex-[1.35] h-12 rounded-full bg-white/12 border border-white/15 flex items-center overflow-hidden divide-x divide-white/15">
                        <button
                          type="button"
                          onClick={() => handleOpenSheetOrTab("lyrics")}
                          aria-label="Open Lyrics"
                          title="Lyrics"
                          className={`flex-1 h-full flex items-center justify-center transition-colors cursor-pointer ${
                            activeTab === "lyrics" && !mobileSheetOpen
                              ? "md:bg-white/15 text-primary md:text-white"
                              : "text-white/85 hover:bg-white/10"
                          }`}
                        >
                          <MdOutlineLyrics size={20} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenSheetOrTab("queue")}
                          aria-label="Open Queue"
                          title="Up Next Queue"
                          className={`flex-1 h-full flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                            activeTab === "queue" && !mobileSheetOpen
                              ? "md:bg-white/15 text-white"
                              : "text-white/85 hover:bg-white/10"
                          }`}
                        >
                          <MdQueueMusic size={21} />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={toggleRepeat}
                        aria-label="Toggle repeat"
                        className={`flex-1 h-12 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                          repeat > 0
                            ? "bg-primary/25 border-primary/50 text-primary"
                            : "bg-white/12 hover:bg-white/18 border-white/15 text-white/85"
                        }`}
                      >
                        {repeat === 2 ? <MdRepeatOne size={20} /> : <MdRepeat size={20} />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Desktop Right Column: Up Next vs Lyrics Tab Section */}
                <div className="hidden md:flex flex-1 flex-col md:w-[52%] px-6 md:px-10 py-4 min-h-0 overflow-hidden">
                  {/* Segmented Tab Switcher */}
                  <div className="pb-3 flex items-center justify-between border-b border-white/10 flex-shrink-0">
                    <div className="flex items-center gap-1.5 bg-white/10 p-1 rounded-xl border border-white/15 backdrop-blur-md">
                      <button
                        onClick={() => setActiveTab("queue")}
                        className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-all duration-200 outline-none focus:outline-none ${activeTab === "queue"
                            ? "bg-white text-black shadow-md"
                            : "text-gray-300 hover:text-white"
                          }`}
                      >
                        Up Next ({queue.length})
                      </button>
                      <button
                        onClick={() => setActiveTab("lyrics")}
                        className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-all duration-200 flex items-center gap-1.5 outline-none focus:outline-none ${activeTab === "lyrics"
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
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-red-500/20 text-xs font-semibold text-gray-300 hover:text-red-300 transition-colors cursor-pointer"
                      >
                        <MdDeleteSweep size={16} />
                        Clear
                      </button>
                    )}
                  </div>

                  {/* Desktop Right Body */}
                  {activeTab === "lyrics" ? (
                    <div className="flex-1 overflow-hidden flex flex-col min-h-0 relative">
                      <LyricsPanel currentSong={currentSong} isCompact={false} />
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
                    initial={{ y: "100%" }}
                    animate={{ y: 0 }}
                    exit={{ y: "100%" }}
                    transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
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

                    {/* Sleek Segmented Pill Tabs (Up Next | Lyrics) - Eliminates Clunky Box Border */}
                    <div className="relative z-10 flex items-center justify-center py-2 px-4 border-b border-white/10 bg-black/20 backdrop-blur-md flex-shrink-0">
                      <div className="inline-flex items-center bg-white/10 p-1 rounded-full border border-white/10 shadow-inner">
                        <button
                          type="button"
                          onClick={() => setMobileSheetTab("queue")}
                          className={`px-5 py-1.5 rounded-full text-xs uppercase tracking-wider font-bold transition-all duration-200 outline-none focus:outline-none ${mobileSheetTab === "queue"
                              ? "bg-white text-black shadow-md"
                              : "text-white/60 hover:text-white"
                            }`}
                        >
                          Up next ({queue.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMobileSheetTab("lyrics")}
                          className={`px-5 py-1.5 rounded-full text-xs uppercase tracking-wider font-bold transition-all duration-200 flex items-center gap-1.5 outline-none focus:outline-none ${mobileSheetTab === "lyrics"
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
                          <LyricsPanel currentSong={currentSong} isCompact={false} />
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
