import React, { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PlayerContext } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import { sharePlaylist } from "../utils/playlistShare";
import {
  MdChevronLeft,
  MdChevronRight,
  MdAdd,
  MdShare,
  MdContentCopy,
  MdDeleteOutline,
  MdClose,
  MdLibraryMusic,
} from "react-icons/md";
import CardSkeleton from "../components/CardSkeleton";
import PlaylistCard from "../components/PlaylistCard";
import { m, AnimatePresence } from "framer-motion";

// Pure Component handling Featured Playlists display (reused on Home)
export const PlaylistsContent = React.memo(
  ({ className = "", compact = false, title, homePlaylists, loading, cleanTitle }) => {
    const navigate = useNavigate();

    const [currentPage, setCurrentPage] = useState(0);
    const [direction, setDirection] = useState(0);
    const cardsPerPage = 4;

    const handlePlaylistClick = (playlist) => {
      navigate(`/playlist/${playlist.id}`, { state: { playlist } });
    };

    const totalPages = Math.ceil((homePlaylists?.length || 0) / cardsPerPage);

    const nextPage = () => {
      if (currentPage < totalPages - 1) {
        setDirection(1);
        setCurrentPage((prev) => prev + 1);
      }
    };

    const prevPage = () => {
      if (currentPage > 0) {
        setDirection(-1);
        setCurrentPage((prev) => prev - 1);
      }
    };

    const currentCards =
      homePlaylists?.slice(
        currentPage * cardsPerPage,
        (currentPage + 1) * cardsPerPage
      ) || [];

    const variants = {
      enter: (dir) => ({ x: dir > 0 ? 50 : -50, opacity: 0 }),
      center: { x: 0, opacity: 1 },
      exit: (dir) => ({ x: dir > 0 ? -50 : 50, opacity: 0 }),
    };

    if (loading && (!homePlaylists || homePlaylists.length === 0)) {
      if (compact) {
        return (
          <div className={`w-full ${className}`}>
            {title && (
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl md:text-3xl font-display font-bold text-white tracking-tight">
                  {title}
                </h2>
              </div>
            )}
            <div className="sm:hidden flex flex-col gap-1">
              {[...Array(4)].map((_, i) => (
                <CardSkeleton key={i} compact={true} />
              ))}
            </div>
            <div className="hidden sm:flex overflow-x-hidden gap-3 pb-2">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="flex-shrink-0 w-32">
                  <CardSkeleton compact={false} />
                </div>
              ))}
            </div>
          </div>
        );
      }

      return (
        <div className={`w-full ${className}`}>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {[...Array(12)].map((_, i) => (
              <CardSkeleton key={i} compact={false} />
            ))}
          </div>
        </div>
      );
    }

    if (compact) {
      return (
        <div className={`w-full ${className}`}>
          {title && (
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl md:text-3xl font-display font-bold text-white tracking-tight">
                {title}
              </h2>

              <div className="sm:hidden flex items-center gap-2">
                {homePlaylists?.length > cardsPerPage && (
                  <>
                    <button
                      onClick={prevPage}
                      disabled={currentPage === 0}
                      className={`p-1 rounded-full transition-colors border border-white/10 ${
                        currentPage === 0
                          ? "text-gray-600 cursor-not-allowed"
                          : "text-white hover:bg-white/10"
                      }`}
                      aria-label="Previous playlist page"
                    >
                      <MdChevronLeft size={22} />
                    </button>
                    <button
                      onClick={nextPage}
                      disabled={currentPage >= totalPages - 1}
                      className={`p-1 rounded-full transition-colors border border-white/10 ${
                        currentPage >= totalPages - 1
                          ? "text-gray-600 cursor-not-allowed"
                          : "text-white hover:bg-white/10"
                      }`}
                      aria-label="Next playlist page"
                    >
                      <MdChevronRight size={22} />
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          <AnimatePresence mode="wait" custom={direction} initial={false}>
            <m.div
              key={`mobile-playlist-${currentPage}`}
              custom={direction}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ type: "tween", ease: "easeInOut", duration: 0.2 }}
              className="sm:hidden flex flex-col gap-1"
            >
              {currentCards.map((playlist) => (
                <PlaylistCard
                  key={playlist.id}
                  playlist={playlist}
                  compact={true}
                  onClick={handlePlaylistClick}
                  cleanTitle={cleanTitle}
                />
              ))}
            </m.div>
          </AnimatePresence>

          <div className="hidden sm:flex overflow-x-auto gap-3 no-scrollbar pb-2">
            {homePlaylists?.slice(0, 8).map((playlist) => (
              <div key={playlist.id} className="flex-shrink-0 w-36">
                <PlaylistCard
                  playlist={playlist}
                  compact={false}
                  onClick={handlePlaylistClick}
                  cleanTitle={cleanTitle}
                />
              </div>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className={`w-full ${className}`}>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {homePlaylists?.map((playlist) => (
            <PlaylistCard
              key={playlist.id}
              playlist={playlist}
              compact={false}
              onClick={handlePlaylistClick}
              cleanTitle={cleanTitle}
            />
          ))}
        </div>

        {(!homePlaylists || homePlaylists.length === 0) && (
          <div className="text-gray-400 text-center py-10">No playlists found.</div>
        )}
      </div>
    );
  }
);

// Full Playlists Page with Custom Library Superpowers + Featured Playlists
const Playlists = () => {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const {
    cleanTitle,
    homePlaylists,
    playlists,
    loading,
    createPlaylist,
    duplicatePlaylist,
    deletePlaylist,
    playSong,
    setQueue,
  } = useContext(PlayerContext);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const created = createPlaylist(newName, [], newDesc);
    setNewName("");
    setNewDesc("");
    setShowCreateModal(false);
    if (created?.id) {
      navigate(`/playlist/${created.id}`);
    }
  };

  const handlePlayCustom = (pl) => {
    if (pl.songs?.length > 0) {
      setQueue(pl.songs);
      playSong(pl.songs[0], {}, 0);
    } else {
      navigate(`/playlist/${pl.id}`);
    }
  };

  const handleShare = async (e, pl) => {
    e.stopPropagation();
    try {
      const res = await sharePlaylist(pl);
      if (res.method === "clipboard") {
        addToast("Shareable playlist link copied!", "success");
      }
    } catch (err) {
      addToast(`Could not share playlist: ${err.message}`, "error");
    }
  };

  return (
    <div className="min-h-full bg-background pb-36 md:pb-28 px-4 md:px-8 py-6 max-w-7xl mx-auto space-y-10 select-none">
      {/* Header & Create Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-5">
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-bold text-white tracking-tight">
            Playlists
          </h1>
          <p className="text-xs md:text-sm text-gray-400 mt-0.5">
            Build, reorder, duplicate, and share your custom mixes or explore curated collections.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal((prev) => !prev)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-primary hover:bg-green-400 text-black font-bold text-sm shadow-lg shadow-primary/20 transition-all cursor-pointer self-start sm:self-auto"
        >
          {showCreateModal ? <MdClose size={18} /> : <MdAdd size={18} />}
          {showCreateModal ? "Cancel" : "New Playlist"}
        </button>
      </div>

      {/* Inline Create Playlist Form */}
      {showCreateModal && (
        <form
          onSubmit={handleCreateSubmit}
          className="bg-surface/60 backdrop-blur-xl border border-primary/30 rounded-2xl p-5 space-y-4 max-w-xl"
        >
          <h2 className="text-base font-bold text-white">Create Custom Playlist</h2>
          <div className="space-y-3">
            <input
              type="text"
              placeholder="Playlist name (e.g. Late Night Drives)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={60}
              autoFocus
              className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-primary/50"
            />
            <input
              type="text"
              placeholder="Description (optional)"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              maxLength={140}
              className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-primary/50"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-gray-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newName.trim()}
              className="px-5 py-2 rounded-xl bg-primary text-black font-bold text-xs hover:bg-green-400 disabled:opacity-40 cursor-pointer"
            >
              Create Playlist
            </button>
          </div>
        </form>
      )}

      {/* Your Library (Custom Playlists) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl md:text-2xl font-display font-bold text-white flex items-center gap-2">
            <MdLibraryMusic className="text-primary" size={22} />
            Your Library ({playlists?.length || 0})
          </h2>
        </div>

        {playlists && playlists.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {playlists.map((pl) => (
              <div key={pl.id} className="flex flex-col gap-1.5">
                <div className="flex-1">
                  <PlaylistCard
                    playlist={pl}
                    cleanTitle={cleanTitle}
                    onClick={() => navigate(`/playlist/${pl.id}`)}
                    onPlay={handlePlayCustom}
                    badge="Custom"
                  />
                </div>
                <div className="flex items-center justify-around bg-surface/50 border border-white/5 rounded-xl py-1 px-2">
                  <button
                    type="button"
                    onClick={(e) => handleShare(e, pl)}
                    aria-label={`Share ${pl.name}`}
                    title="Copy share link"
                    className="p-1.5 text-gray-400 hover:text-primary transition-colors cursor-pointer"
                  >
                    <MdShare size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      duplicatePlaylist(pl.id);
                    }}
                    aria-label={`Duplicate ${pl.name}`}
                    title="Duplicate playlist"
                    className="p-1.5 text-gray-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <MdContentCopy size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deletePlaylist(pl.id);
                    }}
                    aria-label={`Delete ${pl.name}`}
                    title="Delete playlist"
                    className="p-1.5 text-gray-400 hover:text-red-400 transition-colors cursor-pointer"
                  >
                    <MdDeleteOutline size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-surface/30 border border-white/5 rounded-2xl p-6 text-center space-y-2">
            <p className="text-sm font-medium text-gray-300">No custom playlists yet</p>
            <p className="text-xs text-gray-500">
              Click &ldquo;New Playlist&rdquo; above or duplicate any featured playlist below to customize track order and share with friends.
            </p>
          </div>
        )}
      </section>

      {/* Featured Playlists */}
      <section className="space-y-4">
        <h2 className="text-xl md:text-2xl font-display font-bold text-white">
          Featured Playlists
        </h2>
        <PlaylistsContent
          homePlaylists={homePlaylists}
          loading={loading}
          cleanTitle={cleanTitle}
        />
      </section>
    </div>
  );
};

export default Playlists;
