import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  MdPlaylistPlay,
  MdQueueMusic,
  MdFavorite,
  MdFavoriteBorder,
  MdDownloadForOffline,
  MdOfflinePin,
  MdSaveAlt,
  MdPlaylistAdd,
  MdPerson,
  MdAlbum,
  MdClose,
  MdChevronRight,
  MdRadio,
} from "react-icons/md";
import { usePlayerState, usePlayerDispatch } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import api from "../services/apiClient";
import offlineDownloads from "../services/offlineDownloads";
import { normalizeSong } from "../utils/songUtils";

/**
 * Responsive Song Context Menu:
 * - Mobile (< 768px): Bottom sheet overlay
 * - Desktop (>= 768px): Floating glassmorphic popover anchored near trigger button
 */
const SongContextMenu = ({ songData, isOpen, onClose, anchorRect }) => {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { favorites, playlists } = usePlayerState();
  const {
    playNextInQueue,
    addToQueue,
    startSongRadio,
    toggleFavorite,
    addToPlaylist,
    createPlaylist,
    cleanTitle,
  } = usePlayerDispatch();

  const [showPlaylistPicker, setShowPlaylistPicker] = useState(false);
  const [downloadSnapshot, setDownloadSnapshot] = useState(() =>
    offlineDownloads.getSnapshot()
  );
  const menuRef = useRef(null);

  const song = normalizeSong(songData);

  useEffect(() => {
    if (!isOpen) {
      setShowPlaylistPicker(false);
      return;
    }
    const unsub = offlineDownloads.subscribe(setDownloadSnapshot);
    return () => unsub();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || !song) return null;

  const isFav = favorites?.some((f) => String(f.id) === String(song.id));
  const isDone = downloadSnapshot.downloads?.some((d) => String(d.id) === String(song.id));
  const activeEntry = downloadSnapshot.active?.find((a) => String(a.id) === String(song.id));
  const downloadStatus = activeEntry ? "downloading" : isDone ? "downloaded" : "idle";
  const displayTitle = cleanTitle ? cleanTitle(song.title) : song.title;

  const handlePlayNext = (e) => {
    e.stopPropagation();
    playNextInQueue(song);
    onClose();
  };

  const handleAddToQueue = (e) => {
    e.stopPropagation();
    addToQueue(song);
    onClose();
  };

  const handleStartRadio = (e) => {
    e.stopPropagation();
    onClose();
    startSongRadio?.(song);
  };

  const handleFavorite = (e) => {
    e.stopPropagation();
    toggleFavorite(song);
    onClose();
  };

  const handleDownload = async (e) => {
    e.stopPropagation();
    if (downloadStatus === "downloaded") {
      await offlineDownloads.removeDownload(song.id);
      addToast("Removed from offline downloads", "info");
      onClose();
    } else if (downloadStatus === "downloading") {
      offlineDownloads.cancelDownload(song.id);
      addToast("Download cancelled", "info");
      onClose();
    } else {
      onClose();
      try {
        addToast(`Downloading "${displayTitle}"...`, "info");
        await offlineDownloads.downloadTrack(song);
        addToast(`"${displayTitle}" ready offline`, "success");
      } catch (err) {
        addToast(`Download failed: ${err.message}`, "error");
      }
    }
  };

  const handleSaveToDevice = async (e) => {
    e.stopPropagation();
    onClose();
    try {
      addToast(`Saving "${displayTitle}.m4a" to device...`, "info");
      const res = await offlineDownloads.saveToDevice(song);
      addToast(`Saved "${res.filename}"`, "success");
    } catch (err) {
      addToast(`Save failed: ${err.message}`, "error");
    }
  };

  const handleGoToArtist = async (e) => {
    e.stopPropagation();
    onClose();
    if (song.artistId) {
      navigate(`/artist/${song.artistId}`);
      return;
    }
    try {
      const resolved = await api.resolveArtistByName(song.artist);
      if (resolved?.id) {
        navigate(`/artist/${resolved.id}`, { state: { artist: resolved } });
      } else {
        addToast("Artist details not available", "info");
      }
    } catch {
      addToast("Could not load artist page", "error");
    }
  };

  const handleGoToAlbum = async (e) => {
    e.stopPropagation();
    onClose();
    if (song.albumId) {
      navigate(`/album/${song.albumId}`);
      return;
    }
    try {
      const resolved = await api.resolveAlbumByName(song.album);
      if (resolved?.id) {
        navigate(`/album/${resolved.id}`, { state: { album: resolved } });
      } else {
        addToast("Album details not available", "info");
      }
    } catch {
      addToast("Could not load album page", "error");
    }
  };

  // Compute safe desktop anchor coordinates
  const getDesktopStyle = () => {
    if (!anchorRect || typeof window === "undefined") {
      return { top: "50%", left: "50%", transform: "translate(-50%, -50%)" };
    }
    const menuWidth = 240;
    const menuHeight = 320;
    const top = Math.min(
      Math.max(12, anchorRect.bottom + 6),
      window.innerHeight - menuHeight - 16
    );
    const left = Math.min(
      Math.max(12, anchorRect.right - menuWidth),
      window.innerWidth - menuWidth - 16
    );
    return { top: `${top}px`, left: `${left}px`, width: `${menuWidth}px` };
  };

  const menuContent = (
    <div
      className="fixed inset-0 z-[9990] flex items-end md:block bg-black/50 md:bg-transparent backdrop-blur-[1px] md:backdrop-blur-none"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        ref={menuRef}
        onClick={(e) => e.stopPropagation()}
        style={typeof window !== "undefined" && window.innerWidth >= 768 ? getDesktopStyle() : undefined}
        className="w-full md:w-64 md:fixed rb-dock rounded-t-3xl md:rounded-2xl p-3 md:p-2 text-ink animate-in fade-in duration-150"
      >
        {/* Mobile Drag Pill */}
        <div className="w-10 h-1 rounded-full bg-ink-subtle/40 mx-auto mb-3 md:hidden" />

        {/* Mobile Header */}
        <div className="flex items-center gap-3 pb-3 mb-2 border-b border-line md:hidden">
          <img
            src={song.image}
            alt={displayTitle}
            className="w-11 h-11 rounded-xl object-cover bg-tint flex-shrink-0"
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-ink truncate">{displayTitle}</p>
            <p className="text-xs text-ink-muted truncate">{song.artist}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close options"
            className="p-2 rounded-full text-ink-muted hover:text-ink"
          >
            <MdClose size={20} />
          </button>
        </div>

        {showPlaylistPicker ? (
          <div className="space-y-1 max-h-64 overflow-y-auto custom-scrollbar">
            <button
              type="button"
              onClick={() => setShowPlaylistPicker(false)}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-ink-muted hover:text-ink rounded-xl hover:bg-tint cursor-pointer"
            >
              ← Back to actions
            </button>
            {playlists?.length > 0 ? (
              playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    addToPlaylist(pl.id, song);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-sm text-left rounded-xl hover:bg-tint-hover transition-colors cursor-pointer"
                >
                  <span className="truncate">{pl.name}</span>
                  <span className="text-xs text-ink-muted ml-2">{pl.songs?.length || 0}</span>
                </button>
              ))
            ) : (
              <div className="px-3 py-2 text-xs text-ink-muted">No playlists yet</div>
            )}
            <button
              type="button"
              onClick={() => {
                const name = `My Mix ${(playlists?.length || 0) + 1}`;
                createPlaylist(name, [song]);
                onClose();
              }}
              className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-primary font-semibold rounded-xl hover:bg-primary/10 transition-colors cursor-pointer"
            >
              <MdPlaylistAdd size={18} />
              Create New Playlist
            </button>
          </div>
        ) : (
          <div className="space-y-0.5 pb-safe">
            <button
              type="button"
              onClick={handlePlayNext}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl hover:bg-tint-hover transition-colors text-left cursor-pointer"
            >
              <MdPlaylistPlay size={20} className="text-primary flex-shrink-0" />
              <span>Play Next</span>
            </button>

            <button
              type="button"
              onClick={handleAddToQueue}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl hover:bg-tint-hover transition-colors text-left cursor-pointer"
            >
              <MdQueueMusic size={19} className="text-ink-muted flex-shrink-0" />
              <span>Add to Queue</span>
            </button>

            <button
              type="button"
              onClick={handleStartRadio}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl hover:bg-tint-hover transition-colors text-left cursor-pointer"
            >
              <MdRadio size={19} className="text-primary flex-shrink-0" />
              <span>Start Radio</span>
            </button>

            <button
              type="button"
              onClick={handleFavorite}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl hover:bg-tint-hover transition-colors text-left cursor-pointer"
            >
              {isFav ? (
                <MdFavorite size={19} className="text-red-500 flex-shrink-0" />
              ) : (
                <MdFavoriteBorder size={19} className="text-ink-muted flex-shrink-0" />
              )}
              <span>{isFav ? "Remove from Favorites" : "Add to Favorites"}</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl hover:bg-tint-hover transition-colors text-left cursor-pointer"
            >
              {downloadStatus === "downloaded" ? (
                <MdOfflinePin size={19} className="text-primary flex-shrink-0" />
              ) : (
                <MdDownloadForOffline size={19} className="text-ink-muted flex-shrink-0" />
              )}
              <span>
                {downloadStatus === "downloaded"
                  ? "Remove Offline Download"
                  : downloadStatus === "downloading"
                    ? `Cancel Download (${activeEntry?.progress || 0}%)`
                  : "Save Offline (In-App)"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleSaveToDevice}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl hover:bg-tint-hover transition-colors text-left cursor-pointer"
            >
              <MdSaveAlt size={19} className="text-ink-muted flex-shrink-0" />
              <span>Save File to Device</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowPlaylistPicker(true);
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 text-sm rounded-xl hover:bg-tint-hover transition-colors text-left cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <MdPlaylistAdd size={19} className="text-ink-muted flex-shrink-0" />
                <span>Add to Playlist</span>
              </span>
              <MdChevronRight size={18} className="text-ink-subtle" />
            </button>

            <div className="my-1 border-t border-line" />

            {song.artist && song.artist !== "Unknown Artist" && (
              <button
                type="button"
                onClick={handleGoToArtist}
                className="w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl hover:bg-tint-hover transition-colors text-left cursor-pointer"
              >
                <MdPerson size={19} className="text-ink-muted flex-shrink-0" />
                <span className="truncate">Go to Artist</span>
              </button>
            )}

            {song.album && song.album !== "RhythmBox" && song.album !== "Unknown Album" && (
              <button
                type="button"
                onClick={handleGoToAlbum}
                className="w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl hover:bg-tint-hover transition-colors text-left cursor-pointer"
              >
                <MdAlbum size={19} className="text-ink-muted flex-shrink-0" />
                <span className="truncate">Go to Album</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(menuContent, document.body) : null;
};

export default SongContextMenu;
