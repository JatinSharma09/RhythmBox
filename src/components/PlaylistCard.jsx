import React from "react";
import { FaPlay } from "react-icons/fa";

const PlaylistCard = ({ playlist, compact = false, onClick, cleanTitle }) => {
    const handlePlaylistClick = () => {
        if (onClick && playlist) {
            onClick(playlist);
        }
    };

    const getCleanTitle = (name) => {
        return cleanTitle ? cleanTitle(name) : name;
    };

    const fallbackImg = "https://placehold.co/160x160/222222/FFFFFF?text=Playlist";
    const title = getCleanTitle(playlist?.name || "Playlist");

    if (compact) {
        return (
            <div
                className="flex items-center gap-3 p-2 rounded-xl bg-surface hover:bg-white/5 transition-colors cursor-pointer group"
                onClick={handlePlaylistClick}
            >
                {/* Small Thumbnail */}
                <div className="w-12 h-12 rounded-lg overflow-hidden bg-white/5 flex-shrink-0">
                    <img
                        src={playlist?.image || fallbackImg}
                        alt={`${title} cover`}
                        width="48"
                        height="48"
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                    />
                </div>

                {/* Playlist Info */}
                <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-white text-sm truncate group-hover:text-primary transition-colors">
                        {title}
                    </h3>
                    <p className="text-xs text-gray-400 truncate">{playlist?.songCount || 0} songs</p>
                </div>
            </div>
        );
    }

    return (
        <div
            className="relative group bg-surface hover:bg-white/5 border border-white/5 hover:border-white/10 transition-all duration-300 rounded-xl overflow-hidden p-2.5 cursor-pointer hover:-translate-y-1 hover:shadow-xl hover:shadow-black/50 h-full"
            onClick={handlePlaylistClick}
        >
            {/* Playlist Image */}
            <div className="relative w-full aspect-square rounded-lg overflow-hidden shadow-lg mb-2 bg-white/5">
                <img
                    src={playlist?.image || fallbackImg}
                    alt={`${title} cover`}
                    width="160"
                    height="160"
                    loading="lazy"
                    decoding="async"
                    className="object-cover w-full h-full transform group-hover:scale-105 transition-transform duration-300"
                />

                {/* Play Overlay */}
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all duration-300">
                    <div 
                        aria-label={`Play ${title}`}
                        className="bg-primary p-3 rounded-full text-white shadow-lg transform translate-y-2 group-hover:translate-y-0 transition-transform"
                    >
                        <FaPlay className="h-4 w-4 ml-0.5" />
                    </div>
                </div>
            </div>

            {/* Playlist Info */}
            <h3 className="font-semibold text-white text-sm truncate group-hover:text-primary transition-colors">
                {title}
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
                {playlist?.songCount || 0} songs
            </p>
        </div>
    );
};

export default React.memo(PlaylistCard);
