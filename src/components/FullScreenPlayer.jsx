import React, { useState } from "react";
import { LazyMotion, domAnimation, m, AnimatePresence } from "framer-motion";
import { usePlayerState, usePlayerDispatch } from "../context/PlayerContext";
import FullScreenProgressBar from "./FullScreenProgressBar";
import LyricsPanel from "./LyricsPanel";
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
  MdQueueMusic,
  MdSkipNext,
  MdSkipPrevious,
  MdOutlineLyrics,
} from "react-icons/md";
import { FaPlay, FaPause } from "react-icons/fa6";

const FullScreenPlayer = ({ isVisible, onClose }) => {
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
    toggleFavorite,
  } = usePlayerDispatch();

  const [activeTab, setActiveTab] = useState("queue"); // "queue" | "lyrics"
  const [mobileView, setMobileView] = useState("player"); // "player" | "lyrics" | "queue"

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

  // Tab change handler for desktop and mobile
  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setMobileView(tab);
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
            className="fixed inset-0 z-50 bg-[#0F0F0F]"
          >
            {/* Background Blur */}
            <div
              className="absolute inset-0 blur-3xl opacity-30 scale-110 pointer-events-none"
              style={{
                backgroundImage: currentSong?.image ? `url(${currentSong.image})` : "none",
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
            />

            {/* Gradient Overlay */}
            <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-[#0F0F0F]/90 to-[#0F0F0F] pointer-events-none" />

            {/* Content */}
            <div className="relative z-10 h-full flex flex-col">
              {/* Header */}
              <div className="flex items-center justify-between p-4 md:p-4 border-b border-white/5">
                <button
                  onClick={onClose}
                  aria-label="Minimize full screen player"
                  className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-white transition-colors"
                >
                  <MdKeyboardArrowDown size={28} />
                </button>

                <span className="text-xs font-medium tracking-widest uppercase text-white/60">
                  {mobileView === "lyrics" ? "Lyrics" : mobileView === "queue" ? "Up Next" : "Now Playing"}
                </span>

                {/* Mobile View Toggles (Lyrics & Queue) */}
                <div className="flex items-center gap-2 md:hidden">
                  <button
                    onClick={() => setMobileView(mobileView === "lyrics" ? "player" : "lyrics")}
                    aria-label="Toggle lyrics"
                    className={`p-2 rounded-full transition-colors ${
                      mobileView === "lyrics"
                        ? "bg-primary/20 text-primary"
                        : "bg-white/5 hover:bg-white/10 text-white"
                    }`}
                  >
                    <MdOutlineLyrics size={22} />
                  </button>
                  <button
                    onClick={() => setMobileView(mobileView === "queue" ? "player" : "queue")}
                    aria-label="Toggle queue"
                    className={`p-2 rounded-full transition-colors ${
                      mobileView === "queue"
                        ? "bg-primary/20 text-primary"
                        : "bg-white/5 hover:bg-white/10 text-white"
                    }`}
                  >
                    <MdQueueMusic size={22} />
                  </button>
                </div>

                <div className="w-10 hidden md:block" />
              </div>

              {/* Main Content Area */}
              <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
                {/* Main Player Section (Mobile: Full width when in 'player' mode, Desktop: Left 55%) */}
                <div
                  className={`flex flex-col items-center justify-center px-6 md:px-12 md:w-[55%] ${
                    mobileView !== "player" ? "hidden md:flex" : "flex"
                  }`}
                >
                  {/* Album Art with LazyMotion */}
                  <m.div
                    initial={{ scale: 0.92, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.15 }}
                    className="w-full max-w-[280px] md:max-w-[320px] aspect-square mb-8"
                  >
                    <img
                      src={currentSong?.image || "https://placehold.co/320x320/222222/FFFFFF?text=Song"}
                      alt={cleanTitle(currentSong?.title) || "Song art"}
                      width="320"
                      height="320"
                      decoding="async"
                      className="w-full h-full rounded-2xl object-cover shadow-2xl bg-white/5"
                    />
                  </m.div>

                  {/* Song Info */}
                  <div className="w-full max-w-[320px] md:max-w-[400px] text-center mb-6">
                    <div className="flex items-center justify-center gap-3">
                      <div className="flex-1 min-w-0 ml-10">
                        <h1 className="text-xl md:text-2xl font-bold text-white truncate">
                          {cleanTitle(currentSong?.title) || "No song playing"}
                        </h1>
                        <h2 className="text-base md:text-lg text-gray-400 truncate mt-1">
                          {currentSong?.artist || "RhythmBox"}
                        </h2>
                      </div>
                      <button
                        onClick={() => toggleFavorite(currentSong)}
                        aria-label={isFav ? "Remove from favorites" : "Add to favorites"}
                        className={`p-2 rounded-full flex-shrink-0 transition-colors ${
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
                            d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z"
                          />
                        </svg>
                      </button>
                    </div>
                  </div>

                  {/* Zero-Rerender Scrubber Bar */}
                  <div className="w-full max-w-[320px] md:max-w-[400px] mb-8">
                    <FullScreenProgressBar />
                  </div>

                  {/* Playback Controls */}
                  <div className="flex items-center justify-center gap-6 md:gap-8 mb-8">
                    <button
                      onClick={toggleShuffle}
                      aria-label="Toggle shuffle"
                      className={`p-2 transition-colors ${
                        shuffle ? "text-primary" : "text-gray-400 hover:text-white"
                      }`}
                    >
                      <MdShuffle size={24} />
                    </button>

                    <button
                      onClick={playPreviousSong}
                      aria-label="Previous song"
                      className="text-white hover:scale-110 transition-transform active:scale-95"
                    >
                      <MdSkipPrevious size={32} />
                    </button>

                    <button
                      onClick={togglePlayPause}
                      aria-label={isPlaying ? "Pause" : "Play"}
                      className="bg-white text-black rounded-full p-4 hover:scale-105 transition-transform active:scale-95 shadow-xl"
                    >
                      {isPlaying ? (
                        <FaPause className="w-7 h-7 md:w-8 md:h-8 text-black" />
                      ) : (
                        <FaPlay className="w-7 h-7 md:w-8 md:h-8 text-black pl-0.5" />
                      )}
                    </button>

                    <button
                      onClick={playNextSong}
                      aria-label="Next song"
                      className="text-white hover:scale-110 transition-transform active:scale-95"
                    >
                      <MdSkipNext size={32} />
                    </button>

                    <button
                      onClick={toggleRepeat}
                      aria-label="Toggle repeat"
                      className={`p-2 transition-colors ${
                        repeat > 0 ? "text-primary" : "text-gray-400 hover:text-white"
                      }`}
                    >
                      {repeat === 2 ? <MdRepeatOne size={24} /> : <MdRepeat size={24} />}
                    </button>

                    {/* Quick Lyrics Toggle Button */}
                    <button
                      onClick={() => {
                        const target = (activeTab === "lyrics" || mobileView === "lyrics") ? "queue" : "lyrics";
                        handleTabChange(target);
                      }}
                      aria-label="Toggle lyrics"
                      title="Lyrics"
                      className={`p-2 transition-colors ${
                        (activeTab === "lyrics" || mobileView === "lyrics")
                          ? "text-primary bg-primary/10 rounded-full"
                          : "text-gray-400 hover:text-white"
                      }`}
                    >
                      <MdOutlineLyrics size={24} />
                    </button>
                  </div>
                </div>

                {/* Queue / Lyrics Section (Mobile: Conditional Full View, Desktop: Right 45%) */}
                <div
                  className={`flex-1 flex flex-col md:w-[45%] bg-black/20 md:bg-transparent ${
                    mobileView !== "player" ? "flex min-h-0" : "hidden md:flex"
                  }`}
                >
                  {/* Segmented Tab Switcher (Up Next vs Lyrics) */}
                  <div className="p-4 md:p-6 pb-3 flex items-center justify-between border-b border-white/5">
                    <div className="flex items-center gap-1.5 bg-white/5 p-1 rounded-xl border border-white/10">
                      <button
                        onClick={() => handleTabChange("queue")}
                        className={`px-4 py-1.5 rounded-lg text-xs md:text-sm font-semibold transition-all duration-200 ${
                          (mobileView === "queue" || (activeTab === "queue" && mobileView === "player"))
                            ? "bg-white/15 text-white shadow-sm"
                            : "text-gray-400 hover:text-white"
                        }`}
                      >
                        Up Next ({queue.length})
                      </button>
                      <button
                        onClick={() => handleTabChange("lyrics")}
                        className={`px-4 py-1.5 rounded-lg text-xs md:text-sm font-semibold transition-all duration-200 flex items-center gap-1.5 ${
                          (mobileView === "lyrics" || (activeTab === "lyrics" && mobileView === "player"))
                            ? "bg-white/15 text-white shadow-sm"
                            : "text-gray-400 hover:text-white"
                        }`}
                      >
                        <MdOutlineLyrics size={16} />
                        Lyrics
                      </button>
                    </div>

                    {/* Return to player on mobile button */}
                    <button
                      onClick={() => setMobileView("player")}
                      className="md:hidden text-xs text-primary font-medium hover:underline"
                    >
                      Back to Player
                    </button>
                  </div>

                  {/* Tab Body: LyricsPanel or Queue List */}
                  {(activeTab === "lyrics" || mobileView === "lyrics") ? (
                    <div className="flex-1 overflow-hidden flex flex-col min-h-0 relative">
                      <LyricsPanel
                        currentSong={currentSong}
                        onClose={() => setMobileView("player")}
                      />
                    </div>
                  ) : (
                    <div className="flex-1 overflow-y-auto px-4 pb-24 md:pb-6 custom-scrollbar">
                      <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={handleDragEnd}
                      >
                        <SortableContext
                          items={queue.map((item) => item.id)}
                          strategy={verticalListSortingStrategy}
                        >
                          <div className="space-y-2 pt-2">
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
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </LazyMotion>
  );
};

export default React.memo(FullScreenPlayer);
