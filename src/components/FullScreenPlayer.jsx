import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { LazyMotion, domAnimation, m, AnimatePresence } from "framer-motion";
import { usePlayerState, usePlayerDispatch } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import api from "../services/apiClient";
import offlineDownloads from "../services/offlineDownloads";
import FullScreenProgressBar from "./FullScreenProgressBar";
import LyricsPanel from "./LyricsPanel";
import AppleMusicBackground from "./AppleMusicBackground";
import EqualizerPanel from "./EqualizerPanel";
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
  const bgVisualizer = typeof window !== "undefined" ? localStorage.getItem("rhythmbox_bg_visualizer") || "apple-music" : "apple-music";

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

  const handleOpenMobileSheet = (tab) => {
    setMobileSheetTab(tab);
    setMobileSheetOpen(true);
  };

  return (
    <LazyMotion features={domAnimation}>
      <AnimatePresence>
        {isVisible && (
          <m.div
            initial={{ opacity: 0, y: "100%" }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: "100%" }}
            transition={{ duration: 0.35, ease: "circOut" }}
            className="fixed inset-0 z-50 bg-[#09090B] select-none overflow-hidden"
          >
            {/* Apple Music Style Dynamic Animated Fluid Mesh Background */}
            {bgVisualizer !== "minimal-dark" && (
              <AppleMusicBackground currentSong={currentSong} isPlaying={isPlaying} />
            )}

            {/* Content Container */}
            <div className="relative z-10 h-full flex flex-col justify-between">
              {/* Top Header */}
              <div className="flex items-center justify-between px-4 py-2.5 md:py-4 border-b border-white/10 flex-shrink-0 bg-black/10 backdrop-blur-md">
                <button
                  onClick={onClose}
                  aria-label="Minimize full screen player"
                  className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-white transition-colors"
                >
                  <MdKeyboardArrowDown size={28} />
                </button>

                <span className="text-[11px] font-semibold tracking-widest uppercase text-white/70">
                  Now Playing
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEqOpen((prev) => !prev)}
                    aria-label="Open Equalizer"
                    title="Equalizer"
                    className={`p-2 rounded-full transition-colors cursor-pointer ${
                      eqOpen
                        ? "bg-primary/20 text-primary border border-primary/40"
                        : "bg-white/5 hover:bg-white/10 text-white"
                    }`}
                  >
                    <MdEqualizer size={20} />
                  </button>

                  <button
                    onClick={() => handleOpenMobileSheet("queue")}
                    className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-white transition-colors md:hidden"
                    aria-label="Open queue"
                  >
                    <span className="text-xs font-bold text-primary font-mono">{queue.length}</span>
                  </button>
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
                {/* Left Section (Player view on Desktop, Main screen on Mobile) */}
                <div className="flex flex-col items-center justify-between sm:justify-center px-4 md:px-10 py-3 md:py-6 w-full md:w-[48%] h-full overflow-hidden">
                  {/* Album Art with Ambient Colored Glow */}
                  <div className="relative flex items-center justify-center my-auto sm:my-0 sm:mb-6 md:mb-8 flex-shrink-0">
                    {/* Ambient Colored Glow directly behind the art */}
                    <div
                      className="absolute -inset-4 sm:-inset-6 rounded-full blur-2xl opacity-75 pointer-events-none transition-opacity duration-700"
                      style={{
                        backgroundImage: currentSong?.image ? `url(${currentSong.image})` : "none",
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                        filter: "blur(32px) saturate(2.4)",
                        animation: "spin 28s linear infinite",
                        animationPlayState: isPlaying ? "running" : "paused",
                      }}
                    />

                    {/* Album Art with LazyMotion */}
                    <m.div
                      initial={{ scale: 0.94, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 0.15 }}
                      className="relative z-10 w-[78vw] max-w-[340px] xs:max-w-[360px] sm:w-72 sm:h-72 md:w-80 md:h-80 aspect-square flex-shrink-0"
                    >
                      <img
                        src={currentSong?.image || "https://placehold.co/360x360/222222/FFFFFF?text=Song"}
                        alt={cleanTitle(currentSong?.title) || "Song art"}
                        width="360"
                        height="360"
                        decoding="async"
                        className="w-full h-full rounded-2xl object-cover shadow-[0_20px_50px_rgba(0,0,0,0.75)] bg-white/5 border border-white/15"
                      />
                    </m.div>
                  </div>

                  {/* Song Info (Title + Artist + Heart) */}
                  <div className="w-full max-w-[320px] xs:max-w-[340px] sm:max-w-[360px] md:max-w-[420px] mb-3 md:mb-6 flex-shrink-0">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <h1 className="text-xl sm:text-2xl font-bold text-white truncate tracking-tight">
                          {cleanTitle(currentSong?.title) || "No song playing"}
                        </h1>
                        <button
                          type="button"
                          onClick={handleGoToArtist}
                          className="text-sm md:text-base text-gray-300 hover:text-white hover:underline truncate mt-0.5 block max-w-full text-left cursor-pointer"
                        >
                          {currentSong?.artist || "RhythmBox"}
                        </button>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          onClick={handleToggleDownload}
                          aria-label={
                            currentDownloadState.status === "downloaded"
                              ? "Remove offline download"
                              : "Download for offline playback"
                          }
                          title={
                            currentDownloadState.status === "downloaded"
                              ? "Downloaded (Click to remove)"
                              : currentDownloadState.status === "downloading"
                              ? `Downloading ${currentDownloadState.progress}% (Click to cancel)`
                              : "Download offline"
                          }
                          className={`p-2 rounded-full transition-colors cursor-pointer ${
                            currentDownloadState.status === "downloaded"
                              ? "text-primary"
                              : currentDownloadState.status === "downloading"
                              ? "text-primary animate-pulse"
                              : "text-gray-400 hover:text-white"
                          }`}
                        >
                          {currentDownloadState.status === "downloaded" ? (
                            <MdOfflinePin size={22} />
                          ) : currentDownloadState.status === "downloading" ? (
                            <span className="text-[11px] font-bold font-mono">{currentDownloadState.progress}%</span>
                          ) : (
                            <MdDownloadForOffline size={22} />
                          )}
                        </button>
                        <button
                          onClick={() => toggleFavorite(currentSong)}
                          aria-label={isFav ? "Remove from favorites" : "Add to favorites"}
                          className={`p-2 rounded-full flex-shrink-0 transition-colors cursor-pointer ${
                            isFav ? "text-red-500" : "text-gray-400 hover:text-white"
                          }`}
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill={isFav ? "currentColor" : "none"}
                            viewBox="0 0 24 24"
                            strokeWidth={1.5}
                            stroke="currentColor"
                            className="w-6 h-6"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z"
                            />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Scrubber Progress Bar */}
                  <div className="w-full max-w-[320px] xs:max-w-[340px] sm:max-w-[360px] md:max-w-[420px] mb-4 md:mb-7 flex-shrink-0">
                    <FullScreenProgressBar />
                  </div>

                  {/* Playback Controls (Clean 5 controls row) */}
                  <div className="flex items-center justify-center gap-6 sm:gap-7 md:gap-8 mb-4 md:mb-6 flex-shrink-0">
                    <button
                      onClick={toggleShuffle}
                      aria-label="Toggle shuffle"
                      className={`p-2 transition-colors ${
                        shuffle ? "text-primary" : "text-gray-400 hover:text-white"
                      }`}
                    >
                      <MdShuffle size={22} className="md:w-6 md:h-6" />
                    </button>

                    <button
                      onClick={playPreviousSong}
                      aria-label="Previous song"
                      className="text-white hover:scale-110 transition-transform active:scale-95"
                    >
                      <MdSkipPrevious size={32} className="md:w-9 md:h-9" />
                    </button>

                    <button
                      onClick={togglePlayPause}
                      aria-label={isPlaying ? "Pause" : "Play"}
                      className="bg-white text-black rounded-full p-4 md:p-5 hover:scale-105 transition-transform active:scale-95 shadow-2xl"
                    >
                      {isPlaying ? (
                        <FaPause className="w-6 h-6 md:w-8 md:h-8 text-black" />
                      ) : (
                        <FaPlay className="w-6 h-6 md:w-8 md:h-8 text-black pl-0.5" />
                      )}
                    </button>

                    <button
                      onClick={playNextSong}
                      aria-label="Next song"
                      className="text-white hover:scale-110 transition-transform active:scale-95"
                    >
                      <MdSkipNext size={32} className="md:w-9 md:h-9" />
                    </button>

                    <button
                      onClick={toggleRepeat}
                      aria-label="Toggle repeat"
                      className={`p-2 transition-colors ${
                        repeat > 0 ? "text-primary" : "text-gray-400 hover:text-white"
                      }`}
                    >
                      {repeat === 2 ? <MdRepeatOne size={22} className="md:w-6 md:h-6" /> : <MdRepeat size={22} className="md:w-6 md:h-6" />}
                    </button>
                  </div>
                </div>

                {/* Desktop Right Column: Up Next vs Lyrics Tab Section */}
                <div className="hidden md:flex flex-1 flex-col md:w-[52%] px-6 md:px-10 py-4 min-h-0 overflow-hidden">
                  {/* Segmented Tab Switcher */}
                  <div className="pb-3 flex items-center justify-between border-b border-white/10 flex-shrink-0">
                    <div className="flex items-center gap-1.5 bg-white/10 p-1 rounded-xl border border-white/15 backdrop-blur-md">
                      <button
                        onClick={() => setActiveTab("queue")}
                        className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-all duration-200 outline-none focus:outline-none ${
                          activeTab === "queue"
                            ? "bg-white text-black shadow-md"
                            : "text-gray-300 hover:text-white"
                        }`}
                      >
                        Up Next ({queue.length})
                      </button>
                      <button
                        onClick={() => setActiveTab("lyrics")}
                        className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-all duration-200 flex items-center gap-1.5 outline-none focus:outline-none ${
                          activeTab === "lyrics"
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

              {/* MOBILE BOTTOM SLIDING SHELF HANDLE (Frosted Glass Capsule) */}
              <div className="md:hidden border-t border-white/10 bg-white/[0.04] backdrop-blur-2xl px-6 py-3.5 flex items-center justify-around flex-shrink-0">
                <button
                  onClick={() => handleOpenMobileSheet("queue")}
                  className="flex items-center gap-2 text-xs uppercase tracking-wider font-bold text-white/70 hover:text-white transition-colors outline-none focus:outline-none"
                >
                  <span>Up next</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-white font-mono">{queue.length}</span>
                </button>
                <div className="h-3 w-px bg-white/15" />
                <button
                  onClick={() => handleOpenMobileSheet("lyrics")}
                  className="flex items-center gap-2 text-xs uppercase tracking-wider font-bold text-white/70 hover:text-white transition-colors outline-none focus:outline-none"
                >
                  <MdOutlineLyrics size={15} className="text-primary" />
                  <span>Lyrics</span>
                </button>
              </div>

              {/* MOBILE EXPANDED FULL-SCREEN SLIDING BOTTOM SHEET */}
              <AnimatePresence>
                {mobileSheetOpen && (
                  <m.div
                    initial={{ y: "100%" }}
                    animate={{ y: 0 }}
                    exit={{ y: "100%" }}
                    transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                    className="md:hidden fixed inset-0 z-50 bg-[#0B0B0E]/95 backdrop-blur-3xl flex flex-col overflow-hidden"
                  >
                    {/* Living Apple Music Background in Expanded Sheet */}
                    {bgVisualizer !== "minimal-dark" && (
                      <AppleMusicBackground currentSong={currentSong} isPlaying={isPlaying} />
                    )}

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
                        <img
                          src={currentSong?.image || "https://placehold.co/80x80/222222/FFFFFF?text=Song"}
                          alt="Now Playing Thumbnail"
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
                          className={`px-5 py-1.5 rounded-full text-xs uppercase tracking-wider font-bold transition-all duration-200 outline-none focus:outline-none ${
                            mobileSheetTab === "queue"
                              ? "bg-white text-black shadow-md"
                              : "text-white/60 hover:text-white"
                          }`}
                        >
                          Up next ({queue.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMobileSheetTab("lyrics")}
                          className={`px-5 py-1.5 rounded-full text-xs uppercase tracking-wider font-bold transition-all duration-200 flex items-center gap-1.5 outline-none focus:outline-none ${
                            mobileSheetTab === "lyrics"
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
                                  className={`px-3 py-1 rounded-full text-xs font-semibold capitalize whitespace-nowrap transition-colors ${
                                    queueFilter === chip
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
