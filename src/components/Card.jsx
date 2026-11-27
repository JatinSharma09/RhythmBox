import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FaPlay } from "react-icons/fa";
import { MdMoreVert } from "react-icons/md";
import SongContextMenu from "./SongContextMenu";
import { normalizeSong } from "../utils/songUtils";
import api from "../services/apiClient";

const Card = ({ songData, compact = false, playSong, cleanTitle }) => {
  const navigate = useNavigate();
  const [menuState, setMenuState] = useState({ open: false, rect: null });

  const song = useMemo(() => {
    if (!songData) return null;
    return normalizeSong(songData);
  }, [songData]);

  if (!song) return null;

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
  const fallbackImg = "https://placehold.co/170x170/222222/FFFFFF?text=Music";

  // Compact horizontal card for mobile
  if (compact) {
    return (
      <>
        <div
          className="flex items-center gap-3 p-2 rounded-xl bg-surface hover:bg-white/5 transition-colors cursor-pointer group"
          onClick={handlePlay}
        >
          {/* Small Thumbnail with explicit sizing and decoding */}
          <div className="w-12 h-12 rounded-lg overflow-hidden bg-white/5 flex-shrink-0">
            <img
              src={song.image || fallbackImg}
              alt={`${displayTitle} cover`}
              width="48"
              height="48"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          </div>

          {/* Song Info */}
          <div className="flex-1 min-w-0">
            <h3 className="font-medium text-white text-sm line-clamp-1 group-hover:text-primary transition-colors">
              {displayTitle}
            </h3>
            <button
              type="button"
              onClick={handleArtistClick}
              className="text-xs text-gray-400 hover:text-white hover:underline truncate block max-w-full text-left"
            >
              {song.artist}
            </button>
          </div>

          {/* Options Menu */}
          <button
            type="button"
            onClick={handleOpenMenu}
            className="p-2 text-gray-400 hover:text-white transition-colors flex-shrink-0 cursor-pointer"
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

  // Standard card for desktop/tablet
  return (
    <>
      <div
        onClick={handlePlay}
        className="relative w-full group bg-surface hover:bg-white/5 border border-white/5 hover:border-white/10 transition-all duration-300 rounded-2xl overflow-hidden p-3 cursor-pointer max-w-[170px] hover:-translate-y-1 hover:shadow-xl hover:shadow-black/50"
      >
        {/* Album Art with explicit aspect ratio */}
        <div className="relative w-full aspect-square rounded-xl overflow-hidden shadow-lg bg-white/5">
          <img
            src={song.image || fallbackImg}
            alt={`${displayTitle} cover`}
            width="170"
            height="170"
            loading="lazy"
            decoding="async"
            className="object-cover w-full h-full transform group-hover:scale-105 transition-transform duration-300"
          />

          {/* Three-dot Context Menu Trigger */}
          <button
            type="button"
            onClick={handleOpenMenu}
            aria-label={`Options for ${displayTitle}`}
            className="absolute top-2 right-2 z-10 p-1.5 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 hover:bg-black/85 transition-all cursor-pointer"
          >
            <MdMoreVert size={18} />
          </button>

          {/* Play Overlay */}
          <div
            className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all duration-300 backdrop-blur-[2px]"
          >
            <div
              aria-label={`Play ${displayTitle}`}
              className="bg-primary p-3.5 rounded-full text-white shadow-lg transform translate-y-4 group-hover:translate-y-0 transition-transform duration-300 hover:scale-110 hover:bg-green-400"
            >
              <FaPlay className="h-4 w-4 ml-0.5" />
            </div>
          </div>
        </div>

        {/* Title & Artist */}
        <div className="mt-3 text-left">
          <h3 className="font-display font-semibold text-white text-sm line-clamp-1 group-hover:text-primary transition-colors">
            {displayTitle}
          </h3>
          <button
            type="button"
            onClick={handleArtistClick}
            className="text-xs text-gray-400 truncate mt-1 hover:text-white hover:underline transition-colors block max-w-full text-left"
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
