import React, { Suspense, lazy, useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { usePlayerState, usePlayerDispatch } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import api from "../services/apiClient";
import offlineDownloads from "../services/offlineDownloads";
import PlayerProgressBar from "./PlayerProgressBar";
import LivingEqualizer from "./LivingEqualizer";
import SafeImage from "./SafeImage";
import { getInteractiveProps } from "../utils/a11y";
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
  MdClose,
  MdDeleteSweep,
} from "react-icons/md";
import { FaPlay, FaPause } from "react-icons/fa6";

const FullScreenPlayer = lazy(() => import("./FullScreenPlayer"));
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
    clearQueue,
  } = usePlayerDispatch();

  const [queueOpen, setQueueOpen] = useState(false);
  const [downloadSnapshot, setDownloadSnapshot] = useState(() =>
    offlineDownloads.getSnapshot()
  );
  const touchStartRef = useRef(null);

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
    if (e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) {
        playNextSong();
      } else {
        playPreviousSong();
      }
    } else if (dy < -52 && Math.abs(dy) > Math.abs(dx) * 1.5) {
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
        {/* Desktop Up Next Queue Popover */}
        {queueOpen && (
          <aside className="hidden md:flex flex-col ml-auto mb-3 w-88 max-h-[58vh] rounded-3xl rb-dock overflow-hidden pointer-events-auto">
            <div className="flex items-center justify-between px-4 py-3 border-b border-line">
              <div className="flex items-center gap-2">
                <MdQueueMusic size={18} className="text-primary" />
                <span className="text-sm font-bold text-ink">
                  Up Next ({queue.length})
                </span>
              </div>
              <div className="flex items-center gap-1">
                {queue.length > 0 && (
                  <button
                    type="button"
                    onClick={clearQueue}
                    title="Clear Queue"
                    aria-label="Clear Queue"
                    className="p-1.5 rounded-lg text-ink-muted hover:text-red-500 hover:bg-tint transition-colors cursor-pointer"
                  >
                    <MdDeleteSweep size={17} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setQueueOpen(false)}
                  aria-label="Close queue drawer"
                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-tint transition-colors cursor-pointer"
                >
                  <MdClose size={17} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {queue.length === 0 ? (
                <div className="py-10 text-center text-xs text-ink-muted">
                  Your queue is empty.
                </div>
              ) : (
                queue.map((item, idx) => {
                  const active = idx === currentSongIndex;
                  return (
                    <div
                      key={`${item.id}-${idx}`}
                      {...getInteractiveProps(() => playSong(item, {}, idx), `Play ${cleanTitle(item.title)}`)}
                      onClick={() => playSong(item, {}, idx)}
                      className={`flex items-center gap-2.5 p-2 rounded-xl cursor-pointer transition-colors group ${
                        active ? "bg-primary/15 text-primary" : "hover:bg-tint text-ink"
                      }`}
                    >
                      <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-tint flex-shrink-0">
                        <SafeImage
                          src={item.image}
                          alt={cleanTitle(item.title)}
                          width="40"
                          height="40"
                          iconSize={16}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                        {active && (
                          <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-primary">
                            <LivingEqualizer isPlaying={isPlaying} />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold truncate">
                          {cleanTitle(item.title)}
                        </p>
                        <p className="text-[11px] text-ink-muted truncate">
                          {item.artist}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFromQueue(idx);
                        }}
                        aria-label="Remove from queue"
                        className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-ink-muted hover:text-red-500 transition-opacity cursor-pointer"
                      >
                        <MdClose size={15} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}

        {/* Floating Capsule Dock (Simple Solid or Liquid Glass) */}
        <div className="pointer-events-auto max-w-6xl mx-auto rounded-2xl rb-dock overflow-hidden transition-all duration-200">
          {/* Mobile Miniplayer Capsule */}
          <div
            className="md:hidden flex flex-col cursor-pointer"
            onClick={handleMiniplayerClick}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            <PlayerProgressBar edgeOnly />
            <div className="flex items-center gap-3 p-2.5">
              <div className="relative h-11 w-11 rounded-xl overflow-hidden shadow-md flex-shrink-0 bg-tint">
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
                className="w-10 h-10 rounded-full bg-ink text-background flex items-center justify-center flex-shrink-0 active:scale-95 transition-transform shadow-sm cursor-pointer"
              >
                {isPlaying ? (
                  <FaPause className="h-3.5 w-3.5" />
                ) : (
                  <FaPlay className="h-3.5 w-3.5 ml-0.5" />
                )}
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
                  className={`h-13 w-13 rounded-xl object-cover shadow-md group-hover:scale-105 transition-transform duration-200 bg-tint ${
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
                  className="text-ink-muted hover:text-ink hover:scale-110 transition-all cursor-pointer"
                  aria-label="Previous song"
                >
                  <MdSkipPrevious size={28} />
                </button>

                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="w-10 h-10 bg-ink text-background rounded-full flex items-center justify-center hover:scale-105 active:scale-95 transition-transform shadow-md cursor-pointer"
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
                  className="text-ink-muted hover:text-ink hover:scale-110 transition-all cursor-pointer"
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
                className="hidden xl:inline-flex px-2.5 py-1 rounded-full bg-tint hover:bg-tint-hover border border-line text-[11px] font-mono font-semibold text-ink-muted hover:text-ink transition-colors cursor-pointer tabular-nums"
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

      {/* Code-split Full Screen Player Overlay */}
      {isFullScreen && (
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
