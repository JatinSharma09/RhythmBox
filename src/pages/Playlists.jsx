import React, { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PlayerContext } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import { sharePlaylist } from "../utils/playlistShare";
import {
  MdAdd,
  MdShare,
  MdContentCopy,
  MdDeleteOutline,
  MdClose,
  MdLibraryMusic,
} from "react-icons/md";
import CardSkeleton from "../components/CardSkeleton";
import PlaylistCard from "../components/PlaylistCard";

// Pure Component handling Featured Playlists display (reused on Home)
export const PlaylistsContent = React.memo(
  ({ className = "", compact = false, title, homePlaylists, loading, cleanTitle }) => {
    const navigate = useNavigate();

    const handlePlaylistClick = (playlist) => {
      navigate(`/playlist/${playlist.id}`, { state: { playlist } });
    };

    if (loading && (!homePlaylists || homePlaylists.length === 0)) {
      if (compact) {
        return (
          <div className={`w-full ${className}`}>
            {title && (
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl sm:text-2xl md:text-3xl font-display font-bold text-ink tracking-tight">
                  {title}
                </h2>
              </div>
            )}
            <div className="sm:hidden flex overflow-x-hidden gap-3 pb-2">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="flex-shrink-0 w-36">
                  <CardSkeleton compact={false} />
                </div>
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
              <h2 className="text-xl sm:text-2xl md:text-3xl font-display font-bold text-ink tracking-tight">
                {title}
              </h2>
            </div>
          )}

          {/* Mobile: YouTube Music Horizontal Cover Swipe Shelf */}
          <div className="sm:hidden flex overflow-x-auto snap-x snap-mandatory gap-3.5 no-scrollbar pt-1 pb-3 -mx-4 px-4 scroll-px-4">
            {homePlaylists?.map((playlist) => (
              <div key={`mob-pl-${playlist.id}`} className="flex-shrink-0 w-36 snap-start">
                <PlaylistCard
                  playlist={playlist}
                  compact={false}
                  onClick={handlePlaylistClick}
                  cleanTitle={cleanTitle}
                />
              </div>
            ))}
          </div>

          <div className="hidden sm:flex overflow-x-auto snap-x snap-mandatory gap-3.5 no-scrollbar pb-2">
            {homePlaylists?.slice(0, 8).map((playlist) => (
              <div key={playlist.id} className="flex-shrink-0 w-44 snap-start">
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
          <div className="text-ink-muted text-center py-10">No playlists found.</div>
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
    <div className="min-h-full bg-background pb-44 md:pb-28 px-4 md:px-8 py-6 max-w-7xl mx-auto space-y-10 select-none">
      {/* Header & Create Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-bold text-ink tracking-tight">
            Playlists
          </h1>
          <p className="text-xs md:text-sm text-ink-muted mt-0.5">
            Build, reorder, duplicate, and share your custom mixes or explore curated collections.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal((prev) => !prev)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-primary hover:opacity-90 text-on-primary font-bold text-sm shadow-lg shadow-primary/20 transition-[opacity,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer self-start sm:self-auto"
        >
          {showCreateModal ? <MdClose size={18} /> : <MdAdd size={18} />}
          {showCreateModal ? "Cancel" : "New Playlist"}
        </button>
      </div>

      {/* Inline Create Playlist Form */}
      {showCreateModal && (
        <form
          onSubmit={handleCreateSubmit}
          className="rb-panel border border-primary/35 rounded-2xl p-5 space-y-4 max-w-xl shadow-lg"
        >
          <h2 className="text-base font-bold text-ink">Create Custom Playlist</h2>
          <div className="space-y-3">
            <input
              type="text"
              placeholder="Playlist name (e.g. Late Night Drives)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={60}
              autoFocus
              className="w-full rb-card rounded-xl px-4 py-2.5 text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-primary/50"
            />
            <input
              type="text"
              placeholder="Description (optional)"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              maxLength={140}
              className="w-full rb-card rounded-xl px-4 py-2.5 text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-primary/50"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="px-4 py-2 rounded-xl bg-tint hover:bg-tint-hover text-xs font-semibold text-ink-muted cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newName.trim()}
              className="px-5 py-2 rounded-xl bg-primary text-on-primary font-bold text-xs hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              Create Playlist
            </button>
          </div>
        </form>
      )}

      {/* Your Library (Custom Playlists) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl md:text-2xl font-display font-bold text-ink flex items-center gap-2">
            <MdLibraryMusic className="text-primary" size={22} />
            Your Library ({playlists?.length || 0})
          </h2>
        </div>

        {playlists && playlists.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 content-auto">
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
                <div className="flex items-center justify-around rb-card rounded-xl py-1 px-2">
                  <button
                    type="button"
                    onClick={(e) => handleShare(e, pl)}
                    aria-label={`Share ${pl.name}`}
                    title="Copy share link"
                    className="p-1.5 text-ink-muted hover:text-primary transition-colors cursor-pointer"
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
                    className="p-1.5 text-ink-muted hover:text-ink transition-colors cursor-pointer"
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
                    className="p-1.5 text-ink-muted hover:text-red-500 transition-colors cursor-pointer"
                  >
                    <MdDeleteOutline size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rb-card rounded-2xl p-6 text-center space-y-2">
            <p className="text-sm font-medium text-ink">No custom playlists yet</p>
            <p className="text-xs text-ink-muted">
              Click &ldquo;New Playlist&rdquo; above or duplicate any featured playlist below to customize track order and share with friends.
            </p>
          </div>
        )}
      </section>

      {/* Featured Playlists */}
      <section className="space-y-4 content-auto">
        <h2 className="text-xl md:text-2xl font-display font-bold text-ink">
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
