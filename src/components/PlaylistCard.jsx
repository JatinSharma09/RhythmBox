import React, { useMemo } from "react";
import { FaPlay } from "react-icons/fa";

const PlaylistCard = ({
  playlist,
  compact = false,
  onClick,
  onPlay,
  cleanTitle,
  badge,
}) => {
  const handlePlaylistClick = () => {
    if (onClick && playlist) {
      onClick(playlist);
    }
  };

  const handleQuickPlay = (e) => {
    e.stopPropagation();
    if (onPlay && playlist) {
      onPlay(playlist);
    } else if (onClick && playlist) {
      onClick(playlist);
    }
  };

  const getCleanTitle = (name) => {
    return cleanTitle ? cleanTitle(name) : name;
  };

  const fallbackImg = "https://placehold.co/160x160/222222/FFFFFF?text=Playlist";
  const title = getCleanTitle(playlist?.name || "Playlist");
  const count = playlist?.songCount ?? playlist?.songs?.length ?? 0;

  const collage = useMemo(() => {
    if (Array.isArray(playlist?.collageImages) && playlist.collageImages.length >= 4) {
      return playlist.collageImages.slice(0, 4);
    }
    if (!playlist?.image && Array.isArray(playlist?.songs) && playlist.songs.length >= 4) {
      const imgs = playlist.songs.map((s) => s?.image).filter(Boolean);
      if (imgs.length >= 4) return imgs.slice(0, 4);
    }
    return null;
  }, [playlist]);

  const coverImg = playlist?.image || playlist?.songs?.[0]?.image || fallbackImg;

  if (compact) {
    return (
      <div
        className="flex items-center gap-3 p-2 rounded-xl bg-surface hover:bg-white/5 transition-colors cursor-pointer group"
        onClick={handlePlaylistClick}
      >
        <div className="w-12 h-12 rounded-lg overflow-hidden bg-white/5 flex-shrink-0">
          {collage ? (
            <div className="grid grid-cols-2 grid-rows-2 w-full h-full">
              {collage.map((src, i) => (
                <img key={i} src={src} alt="" className="w-full h-full object-cover" loading="lazy" />
              ))}
            </div>
          ) : (
            <img
              src={coverImg}
              alt={`${title} cover`}
              width="48"
              height="48"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-white text-sm truncate group-hover:text-primary transition-colors">
            {title}
          </h3>
          <p className="text-xs text-gray-400 truncate">
            {playlist?.description ? playlist.description : `${count} songs`}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative group bg-surface hover:bg-white/5 border border-white/5 hover:border-white/10 transition-all duration-300 rounded-xl overflow-hidden p-2.5 cursor-pointer hover:-translate-y-1 hover:shadow-xl hover:shadow-black/50 h-full flex flex-col"
      onClick={handlePlaylistClick}
    >
      {/* Playlist Image or 2x2 Collage */}
      <div className="relative w-full aspect-square rounded-lg overflow-hidden shadow-lg mb-2 bg-white/5 flex-shrink-0">
        {collage ? (
          <div className="grid grid-cols-2 grid-rows-2 w-full h-full transform group-hover:scale-105 transition-transform duration-300">
            {collage.map((src, i) => (
              <img key={i} src={src} alt="" className="w-full h-full object-cover" loading="lazy" />
            ))}
          </div>
        ) : (
          <img
            src={coverImg}
            alt={`${title} cover`}
            width="160"
            height="160"
            loading="lazy"
            decoding="async"
            className="object-cover w-full h-full transform group-hover:scale-105 transition-transform duration-300"
          />
        )}

        {badge && (
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 backdrop-blur-md text-[10px] font-bold text-primary border border-primary/30">
            {badge}
          </span>
        )}

        {/* Play Overlay */}
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all duration-300">
          <button
            type="button"
            onClick={handleQuickPlay}
            aria-label={`Play ${title}`}
            className="bg-primary p-3 rounded-full text-black shadow-lg transform translate-y-2 group-hover:translate-y-0 transition-transform hover:scale-110 cursor-pointer"
          >
            <FaPlay className="h-4 w-4 ml-0.5" />
          </button>
        </div>
      </div>

      {/* Playlist Info */}
      <div className="min-w-0 flex-1 flex flex-col justify-between">
        <h3 className="font-semibold text-white text-sm truncate group-hover:text-primary transition-colors">
          {title}
        </h3>
        <p className="text-xs text-gray-400 mt-0.5 truncate">
          {playlist?.description ? playlist.description : `${count} songs`}
        </p>
      </div>
    </div>
  );
};

export default React.memo(PlaylistCard);
