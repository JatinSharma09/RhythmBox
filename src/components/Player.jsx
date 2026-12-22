import React, { Suspense, lazy, useState, useEffect, useRef, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { usePlayerState, usePlayerDispatch } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import api from "../services/apiClient";
import offlineDownloads from "../services/offlineDownloads";
import PlayerProgressBar from "./PlayerProgressBar";
import LivingEqualizer from "./LivingEqualizer";
import SafeImage from "./SafeImage";
import AudioOutputPicker from "./AudioOutputPicker";
import { getInteractiveProps } from "../utils/a11y";
import { createPointerSheenHandler } from "../utils/pointerSheen";
import { rubberBand } from "../utils/motion";
import {
  MdShuffle,
  MdRepeat,
  MdRepeatOne,
  MdSkipNext,
  MdSkipPrevious,
  MdVolumeUp,
  MdOpenInFull,
  MdVolumeOff,
  MdDownloadForOffline,
  MdOfflinePin,
  MdQueueMusic,
} from "react-icons/md";
import { FaPlay, FaPause } from "react-icons/fa6";

const FullScreenPlayer = lazy(() => import("./FullScreenPlayer"));
const PlayerQueueDrawer = lazy(() => import("./PlayerQueueDrawer"));
const SPEED_OPTIONS = [1, 1.25, 1.5, 0.75];

const Player = () => {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const {
    isFullScreen,
    isPlaying,
    volume,
    currentSong,
    currentSongIndex,
    queue,
    shuffle,
    repeat,
    favorites,
    playbackSpeed,
  } = usePlayerState();

  const {
    setIsFullScreen,
    togglePlayPause,
    setVolume,
    cleanTitle,
    playSong,
    playNextSong,
    playPreviousSong,
    toggleShuffle,
    toggleRepeat,
    toggleFavorite,
    changePlaybackSpeed,
    removeFromQueue,
    reorderQueue,
    clearQueue,
  } = usePlayerDispatch();

  const [queueOpen, setQueueOpen] = useState(false);
  const [queueMounted, setQueueMounted] = useState(false);
  const [fullScreenMounted, setFullScreenMounted] = useState(false);
  const [isGestureActive, setIsGestureActive] = useState(false);
  const handlePointerMove = useMemo(() => createPointerSheenHandler(), []);
  const [downloadSnapshot, setDownloadSnapshot] = useState(() =>
    offlineDownloads.getSnapshot()
  );
  const touchStartRef = useRef(null);
  const miniCardRef = useRef(null);
  const dockRef = useRef(null);

  useEffect(() => {
    if (queueOpen) setQueueMounted(true);
  }, [queueOpen]);

  useEffect(() => {
    if (isFullScreen) setFullScreenMounted(true);
  }, [isFullScreen]);

  useEffect(() => {
    return offlineDownloads.subscribe(setDownloadSnapshot);
  }, []);

  const handleVolumeChange = (e) => {
    setVolume(parseFloat(e.target.value));
  };

  const handleMiniplayerClick = (e) => {
    if (
      window.innerWidth < 768 &&
      e.target.closest("button") === null &&
      e.target.closest("input") === null
    ) {
      setIsFullScreen(true);
    }
  };

  const handleTouchStart = (e) => {
    if (e.touches.length !== 1 || e.target.closest("button") || e.target.closest("input")) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      t: performance.now(),
      axis: null,
    };
  };

  const handleTouchMove = (e) => {
    const start = touchStartRef.current;
    if (!start || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;

    if (!start.axis) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      start.axis = Math.abs(dx) >= Math.abs(dy) * 1.15 ? "x" : dy < 0 ? "y" : "cancel";
      if (start.axis !== "cancel") setIsGestureActive(true);
    }

    if (start.axis === "x" && miniCardRef.current) {
      const dampedX = rubberBand(dx * 0.65, 68);
      miniCardRef.current.style.transition = "none";
      miniCardRef.current.style.transform = `translate3d(${dampedX}px, 0, 0)`;
    } else if (start.axis === "y" && dockRef.current && dy < 0) {
      const dampedY = rubberBand(dy * 0.55, 44);
      dockRef.current.style.transition = "none";
      dockRef.current.style.transform = `translate3d(0, ${dampedY}px, 0)`;
    }
  };

  const resetMiniplayerTransform = () => {
    if (miniCardRef.current) {
      miniCardRef.current.style.transition = "transform var(--dur-base) var(--ease-out)";
      miniCardRef.current.style.transform = "translate3d(0, 0, 0)";
    }
    if (dockRef.current) {
      dockRef.current.style.transition = "transform var(--dur-base) var(--ease-out)";
      dockRef.current.style.transform = "translate3d(0, 0, 0)";
    }
    setIsGestureActive(false);
  };

  const handleTouchEnd = (e) => {
    const start = touchStartRef.current;
    if (!start || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    const elapsed = Math.max(1, performance.now() - start.t);
    const vx = Math.abs(dx) / elapsed;
    const vy = Math.abs(dy) / elapsed;
    const axis = start.axis;
    touchStartRef.current = null;
    resetMiniplayerTransform();

    if ((axis === "x" || !axis) && (Math.abs(dx) > 52 || (vx > 0.16 && Math.abs(dx) > 28)) && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) {
        playNextSong();
      } else {
        playPreviousSong();
      }
    } else if ((axis === "y" || !axis) && (dy < -46 || (vy > 0.16 && dy < -24)) && Math.abs(dy) > Math.abs(dx) * 1.3) {
      setIsFullScreen(true);
    }
  };

  const isFav = favorites?.some((f) => f.id === currentSong?.id);
  const currentDownloadState = currentSong?.id
    ? (() => {
        const isDone = downloadSnapshot.downloads?.some(
          (d) => String(d.id) === String(currentSong.id)
        );
        const activeEntry = downloadSnapshot.active?.find(
          (a) => String(a.id) === String(currentSong.id)
        );
        if (activeEntry) {
          return { status: "downloading", progress: activeEntry.progress };
        }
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
    if (
      !currentSong?.artist ||
      currentSong.artist === "RhythmBox" ||
      currentSong.artist === "Select a song to start"
    ) {
      return;
    }
    if (currentSong.artistId) {
      navigate(`/artist/${currentSong.artistId}`);
      return;
    }
    try {
      const resolved = await api.resolveArtistByName(currentSong.artist);
      if (resolved?.id) {
        navigate(`/artist/${resolved.id}`, { state: { artist: resolved } });
      }
    } catch {
      // Ignore fallback error
    }
  };

  const handleCycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(playbackSpeed || 1);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    changePlaybackSpeed(next);
    addToast(`Playback speed: ${next}x`, "info", 1500);
  };

  return (
    <>
      <div className="fixed bottom-[calc(70px+env(safe-area-inset-bottom)+8px)] md:absolute md:bottom-4 left-0 right-0 z-40 px-3 md:px-6 pointer-events-none">
        {/* Up Next Queue Drawer (Lazy-loaded so @dnd-kit stays out of entry bundle, stays mounted for exit transition) */}
        {queueMounted && (
          <Suspense fallback={null}>
            <PlayerQueueDrawer
              isOpen={queueOpen}
              queue={queue}
              currentSongIndex={currentSongIndex}
              isPlaying={isPlaying}
              cleanTitle={cleanTitle}
              playSong={playSong}
              removeFromQueue={removeFromQueue}
              reorderQueue={reorderQueue}
              clearQueue={clearQueue}
              onClose={() => setQueueOpen(false)}
            />
          </Suspense>
        )}

        {/* Floating Capsule Dock (Simple Solid or Liquid Glass) */}
        <div
          ref={dockRef}
          onPointerMove={handlePointerMove}
          className={`pointer-events-auto max-w-6xl mx-auto rounded-2xl rb-dock rb-pointer-glass overflow-hidden transition-[opacity,transform] duration-[var(--dur-base)] ease-[var(--ease-spring)] ${
            isGestureActive ? "rb-will-change" : ""
          }`}
        >
          {/* Mobile Miniplayer Capsule */}
          <div
            className="md:hidden flex flex-col cursor-pointer touch-pan-y"
            onClick={handleMiniplayerClick}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={resetMiniplayerTransform}
          >
            <PlayerProgressBar edgeOnly />
            <div
              ref={miniCardRef}
              className={`flex items-center gap-3 p-2.5 ${isGestureActive ? "rb-will-change" : ""}`}
            >
              <div className="relative h-11 w-11 rounded-lg overflow-hidden shadow-md flex-shrink-0 bg-tint">
                <SafeImage
                  src={currentSong?.image}
                  alt={currentSong?.title ? `${cleanTitle(currentSong.title)} cover` : "Song cover"}
                  width="44"
                  height="44"
                  iconSize={18}
                  decoding="async"
                  className="h-full w-full object-cover"
                />
                {isPlaying && (
                  <span className="absolute bottom-1 right-1 p-1 rounded-md bg-black/65 text-primary">
                    <LivingEqualizer isPlaying={true} className="h-2.5 w-2.5" />
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-ink font-semibold text-sm truncate">
                  {cleanTitle(currentSong?.title) || "No song selected"}
                </p>
                <p className="text-ink-muted text-xs truncate">
                  {currentSong?.artist || "RhythmBox"}
                </p>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePlayPause();
                }}
                aria-label={isPlaying ? "Pause music" : "Play music"}
                className="rb-pressable w-10 h-10 rounded-full bg-ink text-background flex items-center justify-center flex-shrink-0 shadow-sm cursor-pointer"
              >
                <span className="rb-icon-swap">
                  {isPlaying ? (
                    <FaPause className="h-3.5 w-3.5" />
                  ) : (
                    <FaPlay className="h-3.5 w-3.5 ml-0.5" />
                  )}
                </span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  playNextSong();
                }}
                aria-label="Next song"
                className="w-10 h-10 flex items-center justify-center text-ink-muted hover:text-ink rounded-full flex-shrink-0 active:scale-90 transition-transform cursor-pointer"
              >
                <MdSkipNext size={24} />
              </button>
            </div>
          </div>

          {/* Desktop Floating Dock */}
          <div className="hidden md:flex items-center justify-between px-4 lg:px-5 py-2.5 gap-4 h-[76px]">
            {/* Left: Art, Title, Quick Actions */}
            <div className="flex items-center flex-1 min-w-0 gap-3">
              <button
                type="button"
                onClick={() => setIsFullScreen(true)}
                aria-label="Open full screen player"
                className="relative group flex-shrink-0 cursor-pointer rounded-xl"
              >
                <SafeImage
                  src={currentSong?.image}
                  alt={currentSong?.title ? `${cleanTitle(currentSong.title)} cover` : "Song cover"}
                  width="52"
                  height="52"
                  iconSize={20}
                  decoding="async"
                  className={`h-13 w-13 rounded-lg object-cover shadow-md group-hover:scale-105 transition-transform duration-200 bg-tint ${
                    isPlaying ? "ring-2 ring-primary/40" : ""
                  }`}
                />
              </button>

              <div className="min-w-0 flex-1 max-w-[210px]">
                <div className="flex items-center gap-1.5">
                  {isPlaying && (
                    <LivingEqualizer isPlaying={true} className="text-primary flex-shrink-0 h-3 w-3" />
                  )}
                  <button
                    type="button"
                    onClick={() => setIsFullScreen(true)}
                    className="text-ink font-display font-semibold text-sm lg:text-base truncate cursor-pointer hover:underline decoration-primary text-left min-h-[24px]"
                  >
                    {cleanTitle(currentSong?.title) || "No song playing"}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleGoToArtist}
                  className="text-ink-muted font-medium text-xs truncate hover:text-ink hover:underline transition-colors cursor-pointer inline-flex items-center min-h-[24px] py-0.5 max-w-full text-left"
                >
                  {currentSong?.artist || "Select a song to start"}
                </button>
              </div>

              <div className="flex items-center gap-1 ml-1">
                <button
                  type="button"
                  onClick={handleToggleDownload}
                  aria-label={
                    currentDownloadState.status === "downloaded"
                      ? "Remove offline download"
                      : "Download for offline playback"
                  }
                  title={
                    currentDownloadState.status === "downloaded"
                      ? "Downloaded offline"
                      : currentDownloadState.status === "downloading"
                      ? `Downloading ${currentDownloadState.progress}%`
                      : "Download offline"
                  }
                  className={`p-2 rounded-full transition-colors cursor-pointer ${
                    currentDownloadState.status === "downloaded"
                      ? "text-primary bg-primary/10"
                      : currentDownloadState.status === "downloading"
                      ? "text-primary animate-pulse"
                      : "text-ink-muted hover:text-ink hover:bg-tint"
                  }`}
                >
                  {currentDownloadState.status === "downloaded" ? (
                    <MdOfflinePin size={19} />
                  ) : currentDownloadState.status === "downloading" ? (
                    <span className="text-[11px] font-bold font-mono">
                      {currentDownloadState.progress}%
                    </span>
                  ) : (
                    <MdDownloadForOffline size={19} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => toggleFavorite(currentSong)}
                  aria-label={isFav ? "Remove from favorites" : "Add to favorites"}
                  className={`p-2 rounded-full transition-colors cursor-pointer ${
                    isFav
                      ? "text-rose-500 bg-rose-500/10"
                      : "text-ink-muted hover:text-rose-500 hover:bg-tint"
                  }`}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill={isFav ? "currentColor" : "none"}
                    viewBox="0 0 24 24"
                    strokeWidth={1.7}
                    stroke="currentColor"
                    className="w-4.5 h-4.5"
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

            {/* Center: Transport & Scrubber */}
            <div className="flex flex-col items-center flex-1 w-full max-w-xl">
              <div className="flex items-center justify-center gap-4 lg:gap-5">
                <button
                  type="button"
                  onClick={toggleShuffle}
                  className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                    shuffle
                      ? "text-primary bg-primary/15"
                      : "text-ink-muted hover:text-ink hover:bg-tint"
                  }`}
                  title="Shuffle"
                  aria-label="Toggle shuffle"
                >
                  <MdShuffle size={18} />
                </button>

                <button
                  type="button"
                  onClick={playPreviousSong}
                  className="rb-glass-pill text-ink-muted hover:text-ink hover:scale-110 transition-transform cursor-pointer"
                  aria-label="Previous song"
                >
                  <MdSkipPrevious size={28} />
                </button>

                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="rb-glass-pill w-10 h-10 bg-ink text-background rounded-full flex items-center justify-center hover:scale-105 transition-transform shadow-md cursor-pointer"
                  aria-label={isPlaying ? "Pause" : "Play"}
                >
                  {isPlaying ? (
                    <FaPause className="h-3.5 w-3.5" />
                  ) : (
                    <FaPlay className="h-3.5 w-3.5 ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={playNextSong}
                  className="rb-glass-pill text-ink-muted hover:text-ink hover:scale-110 transition-transform cursor-pointer"
                  aria-label="Next song"
                >
                  <MdSkipNext size={28} />
                </button>

                <button
                  type="button"
                  onClick={toggleRepeat}
                  className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                    repeat > 0
                      ? "text-primary bg-primary/15"
                      : "text-ink-muted hover:text-ink hover:bg-tint"
                  }`}
                  title="Repeat"
                  aria-label="Toggle repeat"
                >
                  {repeat === 2 ? <MdRepeatOne size={18} /> : <MdRepeat size={18} />}
                </button>
              </div>

              <PlayerProgressBar className="mt-1" />
            </div>

            {/* Right: Speed, Queue Drawer, Volume, Fullscreen */}
            <div className="flex items-center justify-end flex-1 gap-2 lg:gap-2.5">
              <button
                type="button"
                onClick={handleCycleSpeed}
                title="Playback speed"
                className="hidden xl:inline-flex min-h-[24px] items-center rb-glass-pill rb-pill-refract px-2.5 py-1 rounded-full bg-tint hover:bg-tint-hover border border-line text-[11px] font-mono font-semibold text-ink-muted hover:text-ink transition-colors cursor-pointer tabular-nums"
              >
                {playbackSpeed || 1}x
              </button>

              <button
                type="button"
                onClick={() => setQueueOpen((prev) => !prev)}
                aria-label="Toggle Up Next queue"
                title="Up Next Queue"
                className={`relative p-2 rounded-full transition-colors cursor-pointer ${
                  queueOpen
                    ? "bg-primary/15 text-primary"
                    : "text-ink-muted hover:text-ink hover:bg-tint"
                }`}
              >
                <MdQueueMusic size={20} />
                {queue.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-primary text-on-primary text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {queue.length}
                  </span>
                )}
              </button>

              <AudioOutputPicker />

              <div className="flex items-center gap-2 group">
                <button
                  type="button"
                  onClick={() => setVolume(volume > 0 ? 0 : 1)}
                  aria-label={volume === 0 ? "Unmute" : "Mute"}
                  className="text-ink-muted hover:text-ink transition-colors cursor-pointer"
                >
                  {volume === 0 ? <MdVolumeOff size={20} /> : <MdVolumeUp size={20} />}
                </button>
                <div className="w-20 lg:w-24 h-1.5 bg-tint-hover rounded-full overflow-hidden relative cursor-pointer">
                  <div
                    className="absolute top-0 left-0 h-full bg-ink group-hover:bg-primary rounded-full transition-colors"
                    style={{ width: `${volume * 100}%` }}
                  />
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={volume}
                    onChange={handleVolumeChange}
                    aria-label="Volume slider"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(volume * 100)}
                    aria-valuetext={`${Math.round(volume * 100)}% volume`}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsFullScreen(true)}
                aria-label="Open full screen player"
                title="Fullscreen Player (F)"
                className="p-2 text-ink-muted hover:text-ink hover:bg-tint rounded-full transition-colors cursor-pointer"
              >
                <MdOpenInFull size={18} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Code-split Full Screen Player Overlay (kept mounted after first open so exit animation finishes) */}
      {fullScreenMounted && (
        <Suspense fallback={null}>
          <FullScreenPlayer
            isVisible={isFullScreen}
            onClose={() => setIsFullScreen(false)}
          />
        </Suspense>
      )}
    </>
  );
};

export default React.memo(Player);
