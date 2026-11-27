import React, { Suspense, lazy, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { usePlayerState, usePlayerDispatch } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import api from "../services/apiClient";
import offlineDownloads from "../services/offlineDownloads";
import PlayerProgressBar from "./PlayerProgressBar";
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
} from "react-icons/md";
import { FaPlay, FaPause } from "react-icons/fa6";

const FullScreenPlayer = lazy(() => import("./FullScreenPlayer"));

const Player = () => {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const {
    isFullScreen,
    isPlaying,
    volume,
    currentSong,
    shuffle,
    repeat,
    favorites,
  } = usePlayerState();

  const {
    setIsFullScreen,
    togglePlayPause,
    setVolume,
    cleanTitle,
    playNextSong,
    playPreviousSong,
    toggleShuffle,
    toggleRepeat,
    toggleFavorite,
  } = usePlayerDispatch();

  const [downloadSnapshot, setDownloadSnapshot] = useState(() => offlineDownloads.getSnapshot());
  useEffect(() => {
    return offlineDownloads.subscribe(setDownloadSnapshot);
  }, []);

  const handleVolumeChange = (e) => {
    const vol = parseFloat(e.target.value);
    setVolume(vol);
  };

  // Handle miniplayer click on mobile
  const handleMiniplayerClick = (e) => {
    if (window.innerWidth < 768 && e.target.closest("button") === null && e.target.closest("input") === null) {
      setIsFullScreen(true);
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
    if (!currentSong?.artist || currentSong.artist === "RhythmBox" || currentSong.artist === "Select a song to start") return;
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

  return (
    <div className="fixed bottom-[68px] md:bottom-0 w-full z-50">
      <div className="bg-surface/95 backdrop-blur-xl border-t border-white/10 transition-all duration-300">
        {/* Mobile Miniplayer */}
        <div
          className="md:hidden flex flex-col p-2.5 cursor-pointer"
          onClick={handleMiniplayerClick}
        >
          <div className="flex items-center gap-3">
            {/* Album Art */}
            <img
              src={currentSong?.image || "https://placehold.co/96x96/222222/FFFFFF?text=Song"}
              alt={currentSong?.title ? `${cleanTitle(currentSong.title)} cover` : "Song cover"}
              width="48"
              height="48"
              decoding="async"
              className="h-12 w-12 rounded-lg object-cover shadow-lg flex-shrink-0 bg-white/5"
            />

            {/* Song Info */}
            <div className="flex-1 min-w-0">
              <p className="text-white font-semibold text-sm truncate">
                {cleanTitle(currentSong?.title) || "No song selected"}
              </p>
              <p className="text-gray-400 text-xs truncate">
                {currentSong?.artist || "RhythmBox"}
              </p>
            </div>

            {/* Play/Pause Button */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                togglePlayPause();
              }}
              aria-label={isPlaying ? "Pause music" : "Play music"}
              className="bg-white rounded-full p-2.5 flex-shrink-0 active:scale-95 transition-transform"
            >
              {isPlaying ? (
                <FaPause className="text-black h-4 w-4 ml-0.5" />
              ) : (
                <FaPlay className="text-black h-4 w-4 ml-0.5" />
              )}
            </button>

            {/* Next Button */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                playNextSong();
              }}
              aria-label="Next song"
              className="text-gray-300 p-2 flex-shrink-0 active:scale-90 transition-transform"
            >
              <MdSkipNext size={24} />
            </button>
          </div>
        </div>

        {/* Desktop Player */}
        <div className="hidden md:flex items-center justify-between px-4 py-3 gap-4 h-[88px]">
          {/* Song Info */}
          <div className="flex items-center flex-1 min-w-0">
            <div className="relative group flex-shrink-0">
              <img
                src={currentSong?.image || "https://placehold.co/112x112/222222/FFFFFF?text=Song"}
                alt={currentSong?.title ? `${cleanTitle(currentSong.title)} cover` : "Song cover"}
                width="56"
                height="56"
                decoding="async"
                className="h-14 w-14 rounded-lg object-cover shadow-lg group-hover:scale-105 transition-transform duration-300 bg-white/5"
              />
              <div className="absolute inset-0 bg-black/20 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="ml-3 min-w-0 overflow-hidden">
              <p
                onClick={() => setIsFullScreen(true)}
                className="text-white font-display font-semibold text-base truncate cursor-pointer hover:underline decoration-primary"
              >
                {cleanTitle(currentSong?.title) || "No song playing"}
              </p>
              <button
                type="button"
                onClick={handleGoToArtist}
                className="text-gray-400 font-medium text-sm truncate hover:text-white hover:underline transition-colors cursor-pointer block max-w-full text-left"
              >
                {currentSong?.artist || "Select a song to start"}
              </button>
            </div>
          </div>

          {/* Song Actions (Heart + Download) */}
          <div className="flex items-center gap-2 mr-4">
            <button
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
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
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
              className={`text-gray-400 hover:text-red-500 transition-colors cursor-pointer ${
                isFav ? "text-red-500" : ""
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

          {/* Controls */}
          <div className="flex flex-col items-center flex-1 w-full max-w-xl">
            <div className="flex items-center justify-center gap-6">
              {/* Shuffle Button */}
              <button
                onClick={toggleShuffle}
                className={`p-2 rounded-full transition-all duration-200 ${
                  shuffle
                    ? "text-primary bg-primary/10"
                    : "text-gray-400 hover:text-white hover:bg-white/5"
                }`}
                title="Shuffle"
                aria-label="Toggle shuffle"
              >
                <MdShuffle size={20} />
              </button>

              {/* Previous Button */}
              <button
                onClick={playPreviousSong}
                className="text-gray-300 hover:text-white hover:scale-110 transition-all duration-200"
                aria-label="Previous song"
              >
                <MdSkipPrevious size={32} />
              </button>

              {/* Play/Pause Button */}
              <button
                onClick={togglePlayPause}
                className="bg-white rounded-full p-2.5 hover:scale-105 transition-all duration-200 shadow-lg shadow-white/10"
                aria-label={isPlaying ? "Pause" : "Play"}
              >
                {isPlaying ? (
                  <FaPause className="text-black h-4 w-4" />
                ) : (
                  <FaPlay className="text-black h-4 w-4 ml-0.5" />
                )}
              </button>

              {/* Next Button */}
              <button
                onClick={playNextSong}
                className="text-gray-300 hover:text-white hover:scale-110 transition-all duration-200"
                aria-label="Next song"
              >
                <MdSkipNext size={32} />
              </button>

              {/* Repeat Button */}
              <button
                onClick={toggleRepeat}
                className={`p-2 rounded-full transition-all duration-200 ${
                  repeat > 0
                    ? "text-primary bg-primary/10"
                    : "text-gray-400 hover:text-white hover:bg-white/5"
                }`}
                title="Repeat"
                aria-label="Toggle repeat"
              >
                {repeat === 2 ? <MdRepeatOne size={20} /> : <MdRepeat size={20} />}
              </button>
            </div>

            {/* Zero-Rerender Scrubber Bar */}
            <PlayerProgressBar className="mt-2" />
          </div>

          {/* Volume + Fullscreen */}
          <div className="flex items-center justify-end flex-1 gap-4">
            <div className="flex items-center gap-2 group">
              <button
                onClick={() => setVolume(volume > 0 ? 0 : 1)}
                aria-label={volume === 0 ? "Unmute" : "Mute"}
                className="text-gray-400 hover:text-white transition-colors"
              >
                {volume === 0 ? <MdVolumeOff size={24} /> : <MdVolumeUp size={24} />}
              </button>
              <div className="w-24 h-1 bg-white/10 rounded-full overflow-hidden relative cursor-pointer">
                <div
                  className="absolute top-0 left-0 h-full bg-white rounded-full group-hover:bg-primary transition-colors"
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
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
            </div>

            {/* Desktop Fullscreen */}
            <button
              onClick={() => setIsFullScreen(true)}
              aria-label="Open full screen player"
              className="p-2 text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition-all"
            >
              <MdOpenInFull size={20} />
            </button>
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
    </div>
  );
};

export default React.memo(Player);
