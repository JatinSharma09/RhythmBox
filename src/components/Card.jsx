import React, { useMemo, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { FaPlay, FaPause } from "react-icons/fa6";
import { MdMoreVert, MdOfflinePin } from "react-icons/md";
import SongContextMenu from "./SongContextMenu";
import LivingEqualizer from "./LivingEqualizer";
import SafeImage from "./SafeImage";
import { usePlayerState } from "../context/PlayerContext";
import offlineDownloads from "../services/offlineDownloads";
import { normalizeSong } from "../utils/songUtils";
import { getInteractiveProps } from "../utils/a11y";
import api from "../services/apiClient";

const Card = ({ songData, compact = false, playSong, cleanTitle }) => {
  const navigate = useNavigate();
  const { currentSong, isPlaying } = usePlayerState();
  const [menuState, setMenuState] = useState({ open: false, rect: null });

  const song = useMemo(() => {
    if (!songData) return null;
    return normalizeSong(songData);
  }, [songData]);
  const downloadedIds = useSyncExternalStore(
    offlineDownloads.subscribeDownloadedIds,
    offlineDownloads.getDownloadedIdsSnapshot
  );

  if (!song) return null;

  const isActive = currentSong?.id && String(currentSong.id) === String(song.id);
  const isOffline = downloadedIds.has(String(song.id));

  const handlePlay = () => {
    if (playSong) {
      playSong(song);
    }
  };

  const handleOpenMenu = (e) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setMenuState({ open: true, rect });
  };

  const handleArtistClick = async (e) => {
    e.stopPropagation();
    if (!song.artist || song.artist === "Unknown Artist" || song.artist === "RhythmBox") return;
    if (song.artistId) {
      navigate(`/artist/${song.artistId}`);
      return;
    }
    try {
      const resolved = await api.resolveArtistByName(song.artist);
      if (resolved?.id) {
        navigate(`/artist/${resolved.id}`, { state: { artist: resolved } });
      }
    } catch {
      // Ignore navigation fallback error
    }
  };

  const displayTitle = cleanTitle ? cleanTitle(song.title) : song.title;

  // Compact horizontal row card
  if (compact) {
    return (
      <>
        <div
          {...getInteractiveProps(handlePlay, `Play ${displayTitle} by ${song.artist}`)}
          className={`flex items-center gap-3 p-2 rounded-2xl rb-card transition-[transform,background-color,border-color,box-shadow] cursor-pointer group ${
            isActive ? "border-primary/45 bg-primary/10" : "hover:bg-tint-hover"
          }`}
          onClick={handlePlay}
        >
          <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-tint flex-shrink-0">
            <SafeImage
              src={song.image}
              alt={`${displayTitle} cover`}
              width="48"
              height="48"
              iconSize={18}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
            {isActive && (
              <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-primary">
                <LivingEqualizer isPlaying={isPlaying} />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <h3
              className={`font-semibold text-sm line-clamp-1 transition-colors ${
                isActive ? "text-primary" : "text-ink group-hover:text-primary"
              }`}
            >
              {displayTitle}
            </h3>
            <button
              type="button"
              onClick={handleArtistClick}
              className="text-xs text-ink-muted hover:text-ink hover:underline truncate inline-flex items-center min-h-[24px] py-0.5 max-w-full text-left cursor-pointer"
            >
              {song.artist}
            </button>
          </div>

          {isOffline && (
            <MdOfflinePin
              size={15}
              className="text-primary flex-shrink-0"
              title="Downloaded for offline playback"
              aria-label="Downloaded for offline playback"
            />
          )}

          <button
            type="button"
            onClick={handleOpenMenu}
            className="p-2 text-ink-muted hover:text-ink transition-colors flex-shrink-0 cursor-pointer"
            aria-label={`Options for ${displayTitle}`}
          >
            <MdMoreVert size={20} />
          </button>
        </div>

        <SongContextMenu
          songData={song}
          isOpen={menuState.open}
          anchorRect={menuState.rect}
          onClose={() => setMenuState({ open: false, rect: null })}
        />
      </>
    );
  }

  // Standard Card (Simple solid or Liquid Glass)
  return (
    <>
      <div
        {...getInteractiveProps(handlePlay, `Play ${displayTitle} by ${song.artist}`)}
        onClick={handlePlay}
        className={`relative w-full group rb-card rounded-2xl overflow-hidden p-3 cursor-pointer hover:-translate-y-1 shadow-sm hover:shadow-xl ${
          isActive ? "ring-1 ring-primary/50 border-primary/45" : ""
        }`}
      >
        <div className="relative w-full aspect-square rounded-xl overflow-hidden bg-tint">
          <SafeImage
            src={song.image}
            alt={`${displayTitle} cover`}
            width="200"
            height="200"
            iconSize={32}
            loading="lazy"
            decoding="async"
            className="object-cover w-full h-full transform group-hover:scale-105 transition-transform duration-300"
          />

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/55 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />

          {isActive && (
            <span className="absolute bottom-2.5 left-2.5 px-2 py-1 rounded-full bg-black/80 text-primary flex items-center gap-1 text-[10px] font-bold">
              <LivingEqualizer isPlaying={isPlaying} className="h-2.5 w-3" />
            </span>
          )}

          {isOffline && (
            <span
              className="absolute top-2 left-2 z-10 w-6 h-6 rounded-full bg-black/70 text-primary flex items-center justify-center shadow"
              title="Downloaded for offline playback"
              aria-label="Downloaded for offline playback"
            >
              <MdOfflinePin size={14} />
            </span>
          )}

          <button
            type="button"
            onClick={handleOpenMenu}
            aria-label={`Options for ${displayTitle}`}
            className="absolute top-2 right-2 z-10 p-1.5 rounded-full bg-black/65 text-white opacity-0 group-hover:opacity-100 hover:bg-black/85 transition-opacity cursor-pointer"
          >
            <MdMoreVert size={17} />
          </button>

          <div
            aria-label={`Play ${displayTitle}`}
            className={`absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-primary text-on-primary shadow-xl flex items-center justify-center transition-all duration-200 hover:scale-110 ${
              isActive
                ? "opacity-100 translate-y-0"
                : "opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0"
            }`}
          >
            {isActive && isPlaying ? (
              <FaPause className="h-3.5 w-3.5" />
            ) : (
              <FaPlay className="h-3.5 w-3.5 ml-0.5" />
            )}
          </div>
        </div>

        <div className="mt-3 text-left">
          <h3
            className={`font-display font-semibold text-sm line-clamp-1 transition-colors ${
              isActive ? "text-primary" : "text-ink group-hover:text-primary"
            }`}
          >
            {displayTitle}
          </h3>
          <button
            type="button"
            onClick={handleArtistClick}
            className="text-xs text-ink-muted truncate inline-flex items-center min-h-[24px] py-0.5 hover:text-ink hover:underline transition-colors max-w-full text-left cursor-pointer"
          >
            {song.artist}
          </button>
        </div>
      </div>

      <SongContextMenu
        songData={song}
        isOpen={menuState.open}
        anchorRect={menuState.rect}
        onClose={() => setMenuState({ open: false, rect: null })}
      />
    </>
  );
};

export default React.memo(Card);
