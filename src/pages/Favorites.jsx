import React, { useContext } from "react";
import { PlayerContext } from "../context/PlayerContext";
import Card from "../components/Card";
import { MdFavorite, MdPlayArrow } from "react-icons/md";

const Favorites = () => {
  const { favorites, playSong, setQueue, cleanTitle } = useContext(PlayerContext);

  const handlePlayAll = () => {
    if (!favorites?.length) return;
    setQueue(favorites);
    playSong(favorites[0], {}, 0);
  };

  return (
    <div className="flex flex-col h-full flex-1 overflow-y-auto bg-background pb-44 md:pb-28">
      <div className="p-4 sm:p-6 md:p-8 max-w-7xl w-full mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-line pb-5">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 flex items-center justify-center text-white shadow-lg shadow-rose-500/20 flex-shrink-0">
              <MdFavorite size={28} />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold font-display text-ink tracking-tight">
                Liked Songs
              </h1>
              <p className="text-ink-muted text-xs sm:text-sm mt-0.5 tabular-nums">
                {favorites?.length || 0} favorite track{favorites?.length === 1 ? "" : "s"}
              </p>
            </div>
          </div>

          {favorites?.length > 0 && (
            <button
              type="button"
              onClick={handlePlayAll}
              className="inline-flex items-center gap-2 bg-primary hover:opacity-90 text-on-primary px-5 py-2.5 rounded-full text-sm font-bold shadow-lg shadow-primary/20 transition-transform hover:scale-105 cursor-pointer self-start sm:self-auto"
            >
              <MdPlayArrow size={20} />
              Play All
            </button>
          )}
        </div>

        {favorites && favorites.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 content-auto">
            {favorites.map((song) => (
              <Card
                key={song.id}
                songData={song}
                playSong={playSong}
                cleanTitle={cleanTitle}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 text-center rb-card rounded-3xl px-4">
            <p className="text-lg font-semibold text-ink">No liked songs yet</p>
            <p className="text-sm mt-2 text-ink-muted max-w-sm">
              Tap the heart icon on any song to save it to your favorites.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Favorites;
