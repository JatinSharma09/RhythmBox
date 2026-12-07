import React, { useMemo } from "react";
import { FaPlay } from "react-icons/fa6";
import SafeImage from "./SafeImage";
import { getInteractiveProps } from "../utils/a11y";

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

  const coverImg = playlist?.image || playlist?.songs?.[0]?.image || "";

  if (compact) {
    return (
      <div
        {...getInteractiveProps(handlePlaylistClick, `Open playlist ${title}`)}
        className="flex items-center gap-3 p-2 rounded-2xl rb-card hover:bg-tint-hover transition-colors cursor-pointer group"
        onClick={handlePlaylistClick}
      >
        <div className="w-12 h-12 rounded-xl overflow-hidden bg-tint flex-shrink-0">
          {collage ? (
            <div className="grid grid-cols-2 grid-rows-2 w-full h-full">
              {collage.map((src, i) => (
                <SafeImage key={i} src={src} alt="" iconSize={12} className="w-full h-full object-cover" loading="lazy" />
              ))}
            </div>
          ) : (
            <SafeImage
              src={coverImg}
              alt={`${title} cover`}
              width="48"
              height="48"
              iconSize={18}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-ink text-sm truncate group-hover:text-primary transition-colors">
            {title}
          </h3>
          <p className="text-xs text-ink-muted truncate">
            {playlist?.description ? playlist.description : `${count} songs`}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      {...getInteractiveProps(handlePlaylistClick, `Open playlist ${title}`)}
      className="relative group rb-card rounded-2xl overflow-hidden p-3 cursor-pointer hover:-translate-y-1 shadow-sm hover:shadow-xl h-full flex flex-col"
      onClick={handlePlaylistClick}
    >
      <div className="relative w-full aspect-square rounded-xl overflow-hidden mb-3 bg-tint flex-shrink-0">
        {collage ? (
          <div className="grid grid-cols-2 grid-rows-2 w-full h-full transform group-hover:scale-105 transition-transform duration-300">
            {collage.map((src, i) => (
              <SafeImage key={i} src={src} alt="" iconSize={16} className="w-full h-full object-cover" loading="lazy" />
            ))}
          </div>
        ) : (
          <SafeImage
            src={coverImg}
            alt={`${title} cover`}
            width="220"
            height="220"
            iconSize={34}
            loading="lazy"
            decoding="async"
            className="object-cover w-full h-full transform group-hover:scale-105 transition-transform duration-300"
          />
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/55 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />

        {badge && (
          <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-black/75 backdrop-blur-md text-[10px] font-bold text-primary border border-primary/40">
            {badge}
          </span>
        )}

        <button
          type="button"
          onClick={handleQuickPlay}
          aria-label={`Play ${title}`}
          className="absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-primary text-on-primary shadow-xl flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 hover:scale-110 cursor-pointer"
        >
          <FaPlay className="h-3.5 w-3.5 ml-0.5" />
        </button>
      </div>

      <div className="min-w-0 flex-1 flex flex-col justify-between">
        <h3 className="font-display font-semibold text-ink text-sm truncate group-hover:text-primary transition-colors">
          {title}
        </h3>
        <p className="text-xs text-ink-muted mt-0.5 line-clamp-1">
          {playlist?.description ? playlist.description : `${count} songs`}
        </p>
      </div>
    </div>
  );
};

export default React.memo(PlaylistCard);
