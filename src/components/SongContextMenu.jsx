import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";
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
import { rubberBand, EASE_OUT_BEZIER, EASE_DRAWER_BEZIER, EASE_EXIT_BEZIER } from "../utils/motion";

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
  const dragRef = useRef(null);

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

  const handleSheetTouchStart = (e) => {
    if (e.touches.length !== 1 || (typeof window !== "undefined" && window.innerWidth >= 768)) return;
    dragRef.current = { y: e.touches[0].clientY, t: performance.now() };
  };

  const handleSheetTouchMove = (e) => {
    if (!dragRef.current || e.touches.length !== 1 || !menuRef.current) return;
    const dy = e.touches[0].clientY - dragRef.current.y;
    const offset = dy >= 0 ? dy : rubberBand(dy * 0.25, 24);
    menuRef.current.style.transition = "none";
    menuRef.current.style.transform = `translate3d(0, ${offset}px, 0)`;
  };

  const handleSheetTouchEnd = (e) => {
    if (!dragRef.current || e.changedTouches.length !== 1) return;
    const dy = e.changedTouches[0].clientY - dragRef.current.y;
    const elapsed = Math.max(1, performance.now() - dragRef.current.t);
    const vy = dy / elapsed;
    dragRef.current = null;
    if (menuRef.current) {
      menuRef.current.style.transition = "transform var(--dur-base) var(--ease-drawer)";
      menuRef.current.style.transform = "translate3d(0, 0, 0)";
    }
    if (dy > 80 || (vy > 0.15 && dy > 36)) {
      onClose();
    }
  };

  const isFav = song ? favorites?.some((f) => String(f.id) === String(song.id)) : false;
  const isDone = song ? downloadSnapshot.downloads?.some((d) => String(d.id) === String(song.id)) : false;
  const activeEntry = song ? downloadSnapshot.active?.find((a) => String(a.id) === String(song.id)) : null;
  const downloadStatus = activeEntry ? "downloading" : isDone ? "downloaded" : "idle";
  const displayTitle = song ? (cleanTitle ? cleanTitle(song.title) : song.title) : "";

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

  // Compute safe desktop anchor coordinates + dynamic transform-origin from trigger
  const getDesktopStyle = () => {
    if (!anchorRect || typeof window === "undefined") {
      return {
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        transformOrigin: "center center",
      };
    }
    const menuWidth = 240;
    const menuHeight = 320;
    const flippedUp = anchorRect.bottom + 6 + menuHeight > window.innerHeight - 16;
    const top = flippedUp
      ? Math.max(12, anchorRect.top - menuHeight - 6)
      : Math.min(Math.max(12, anchorRect.bottom + 6), window.innerHeight - menuHeight - 16);
    const alignedRight = anchorRect.right - menuWidth >= 12;
    const left = alignedRight
      ? Math.min(Math.max(12, anchorRect.right - menuWidth), window.innerWidth - menuWidth - 16)
      : Math.min(Math.max(12, anchorRect.left), window.innerWidth - menuWidth - 16);
    const transformOrigin = `${flippedUp ? "bottom" : "top"} ${alignedRight ? "right" : "left"}`;
    return { top: `${top}px`, left: `${left}px`, width: `${menuWidth}px`, transformOrigin };
  };

  const isDesktop = typeof window !== "undefined" && window.innerWidth >= 768;

  const menuContent = (
    <AnimatePresence>
      {isOpen && song && (
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.14 } }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[9990] flex items-end md:block bg-black/55 md:bg-transparent"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
        >
          <m.div
            ref={menuRef}
            onClick={(e) => e.stopPropagation()}
            initial={
              isDesktop
                ? { opacity: 0, transform: "translate3d(0, -6px, 0) scale(0.96)" }
                : { transform: "translate3d(0, 100%, 0)" }
            }
            animate={
              isDesktop
                ? { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }
                : { transform: "translate3d(0, 0, 0)" }
            }
            exit={
              isDesktop
                ? {
                    opacity: 0,
                    transform: "translate3d(0, -4px, 0) scale(0.96)",
                    transition: { duration: 0.12, ease: EASE_EXIT_BEZIER },
                  }
                : {
                    transform: "translate3d(0, 100%, 0)",
                    transition: { duration: 0.18, ease: EASE_EXIT_BEZIER },
                  }
            }
            transition={{
              duration: isDesktop ? 0.18 : 0.26,
              ease: isDesktop ? EASE_OUT_BEZIER : EASE_DRAWER_BEZIER,
            }}
            style={isDesktop ? getDesktopStyle() : undefined}
            className="w-full md:w-64 md:fixed rb-dock rounded-t-3xl md:rounded-2xl p-3 md:p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-2 text-ink"
          >
            {/* Mobile Drag Handle */}
            <div
              onTouchStart={handleSheetTouchStart}
              onTouchMove={handleSheetTouchMove}
              onTouchEnd={handleSheetTouchEnd}
              className="w-full py-1 -mt-1 mb-2 md:hidden touch-none cursor-grab"
            >
              <div className="w-10 h-1 rounded-full bg-ink-subtle/40 mx-auto" />
            </div>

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
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== "undefined" ? createPortal(menuContent, document.body) : null;
};

export default SongContextMenu;
