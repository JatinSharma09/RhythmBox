import React, { useContext, useEffect, useState, useMemo, useRef } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { PlayerContext } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import api from "../services/apiClient";
import { normalizeSong, parseDurationSeconds } from "../utils/songUtils";
import { decodePlaylistFromParam, sharePlaylist } from "../utils/playlistShare";
import SongContextMenu from "../components/SongContextMenu";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { FaSpinner } from "react-icons/fa";
import {
  MdShuffle,
  MdPlayArrow,
  MdMoreVert,
  MdDragHandle,
  MdEdit,
  MdContentCopy,
  MdShare,
  MdDeleteOutline,
  MdClose,
  MdQueueMusic,
  MdLibraryAdd,
  MdArrowBack,
} from "react-icons/md";

const SortablePlaylistTrackRow = ({
  song,
  index,
  isCustom,
  cleanTitle,
  resolvedDuration,
  onPlay,
  onRemove,
  onOpenMenu,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: `${song.id}-${index}`, disabled: !isCustom });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 20 : 1,
  };

  const title = cleanTitle(song.name || song.title);
  const artist =
    song.artists?.all?.[0]?.name ||
    song.artists?.primary?.[0]?.name ||
    song.artist ||
    "Unknown";
  const img =
    song.image?.[1]?.url ||
    song.image?.[0]?.url ||
    (typeof song.image === "string" ? song.image : "") ||
    "https://placehold.co/44x44/222222/FFFFFF?text=Song";

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={() => {
        if (!isDragging) onPlay(song);
      }}
      className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/5 active:bg-white/10 cursor-pointer transition-colors group"
    >
      {isCustom && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          aria-label="Drag to reorder track"
          className="p-1 text-gray-500 hover:text-white cursor-grab active:cursor-grabbing touch-none flex-shrink-0"
        >
          <MdDragHandle size={20} />
        </button>
      )}

      <img
        src={img}
        alt={title}
        className="w-11 h-11 rounded-lg object-cover bg-white/5 flex-shrink-0"
        loading="lazy"
      />

      <div className="flex-1 min-w-0">
        <p className="text-white text-sm font-medium truncate group-hover:text-primary transition-colors">
          {title}
        </p>
        <p className="text-gray-400 text-xs truncate">{artist}</p>
      </div>

      <div className="flex items-center gap-1.5 flex-shrink-0">
        {(() => {
          const dur = parseDurationSeconds(song.duration) || resolvedDuration || 0;
          return (
            <span className="text-gray-500 text-xs tabular-nums hidden sm:inline">
              {dur > 0
                ? `${Math.floor(dur / 60)}:${(dur % 60).toString().padStart(2, "0")}`
                : ""}
            </span>
          );
        })()}
        {isCustom && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove(song.id);
            }}
            aria-label={`Remove ${title} from playlist`}
            className="p-1.5 rounded-full text-gray-500 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
          >
            <MdClose size={17} />
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenMenu(song, e.currentTarget.getBoundingClientRect());
          }}
          aria-label={`Options for ${title}`}
          className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <MdMoreVert size={18} />
        </button>
      </div>
    </div>
  );
};

const PlaylistDetail = () => {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const {
    playSong,
    cleanTitle,
    setQueue,
    addMultipleToQueue,
    playlists,
    renamePlaylist,
    reorderPlaylistSongs,
    duplicatePlaylist,
    removeFromPlaylist,
    deletePlaylist,
    createPlaylist,
  } = useContext(PlayerContext);

  const sharedDataParam = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.get("data");
  }, [location.search]);

  const customMatch = useMemo(
    () => playlists?.find((pl) => String(pl.id) === String(id)) || null,
    [playlists, id]
  );

  const sharedPlaylist = useMemo(() => {
    if (id === "shared" && sharedDataParam) {
      return decodePlaylistFromParam(sharedDataParam);
    }
    return null;
  }, [id, sharedDataParam]);

  const [remotePlaylist, setRemotePlaylist] = useState(
    location.state?.playlist || null
  );
  const [loading, setLoading] = useState(
    !customMatch && !sharedPlaylist && !location.state?.playlist
  );
  const [error, setError] = useState(null);
  const [menuState, setMenuState] = useState({ open: false, song: null, rect: null });

  // Rename / Edit Modal state
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [durationMap, setDurationMap] = useState({});
  const fetchedDurationIdsRef = useRef(new Set());

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    if (customMatch || sharedPlaylist) {
      setLoading(false);
      setError(null);
      return;
    }
    if (location.state?.playlist) {
      setRemotePlaylist(location.state.playlist);
      setLoading(false);
      return;
    }
    if (!id || id === "shared") {
      setError("Shared playlist link is invalid or incomplete.");
      setLoading(false);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError(null);
    api
      .getPlaylist(id)
      .then((data) => {
        if (isMounted) {
          if (data) {
            setRemotePlaylist(data);
          } else {
            setError("Playlist not found");
          }
        }
      })
      .catch((err) => {
        if (isMounted) setError(err.message || "Failed to load playlist");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id, customMatch, sharedPlaylist, location.state?.playlist]);

  const playlist = customMatch || sharedPlaylist || remotePlaylist;
  const isCustom = Boolean(customMatch);

  // Batch-enrich missing track durations (e.g. from older localStorage history/favorites)
  useEffect(() => {
    const rawList = playlist?.songs || [];
    const missingIds = rawList
      .filter((s) => {
        const sid = s?.id ? String(s.id) : "";
        return sid && parseDurationSeconds(s.duration) <= 0 && !fetchedDurationIdsRef.current.has(sid);
      })
      .map((s) => String(s.id));

    if (missingIds.length === 0) return;
    missingIds.forEach((sid) => fetchedDurationIdsRef.current.add(sid));

    let mounted = true;
    api
      .getSongsByIds(missingIds)
      .then((fetchedSongs) => {
        if (!mounted || !Array.isArray(fetchedSongs) || fetchedSongs.length === 0) return;
        const updates = {};
        for (const s of fetchedSongs) {
          const d = parseDurationSeconds(s?.duration);
          if (s?.id && d > 0) {
            updates[String(s.id)] = d;
          }
        }
        if (Object.keys(updates).length > 0) {
          setDurationMap((prev) => ({ ...prev, ...updates }));
        }
      })
      .catch(() => {
        // Non-critical enrichment fallback
      });

    return () => {
      mounted = false;
    };
  }, [playlist]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-white p-6">
        <FaSpinner className="animate-spin text-primary text-4xl mb-4" />
        <p className="text-gray-400">Loading playlist...</p>
      </div>
    );
  }

  if (error || !playlist) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-white p-6 text-center">
        <p className="text-gray-400 mb-4">{error || "Playlist not found"}</p>
        <button
          onClick={() => navigate(-1)}
          className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-sm text-white cursor-pointer"
        >
          Go back
        </button>
      </div>
    );
  }

  const normalizedSongs = (playlist.songs || []).map(normalizeSong).filter((s) => s && s.url);

  const handlePlaySong = (song) => {
    playSong(normalizeSong(song));
  };

  const handlePlayAll = () => {
    if (normalizedSongs.length > 0) {
      setQueue(normalizedSongs);
      playSong(normalizedSongs[0], {}, 0);
    }
  };

  const handleShufflePlay = () => {
    if (normalizedSongs.length > 0) {
      const shuffled = [...normalizedSongs].sort(() => Math.random() - 0.5);
      setQueue(shuffled);
      playSong(shuffled[0], {}, 0);
    }
  };

  const handleDragEnd = (event) => {
    if (!isCustom) return;
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const itemIds = (playlist.songs || []).map((s, idx) => `${s.id}-${idx}`);
      const oldIndex = itemIds.indexOf(active.id);
      const newIndex = itemIds.indexOf(over.id);
      if (oldIndex !== -1 && newIndex !== -1) {
        reorderPlaylistSongs(playlist.id, oldIndex, newIndex);
      }
    }
  };

  const handleShare = async () => {
    try {
      const res = await sharePlaylist({ ...playlist, songs: normalizedSongs });
      if (res.method === "clipboard") {
        addToast("Shareable playlist link copied!", "success");
      }
    } catch (err) {
      addToast(`Could not share playlist: ${err.message}`, "error");
    }
  };

  const handleOpenEdit = () => {
    setEditName(cleanTitle(playlist.name));
    setEditDesc(playlist.description || "");
    setIsEditing(true);
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editName.trim()) return;
    renamePlaylist(playlist.id, editName, editDesc);
    setIsEditing(false);
  };

  const handleSaveShared = () => {
    const saved = createPlaylist(
      playlist.name,
      normalizedSongs,
      playlist.description || ""
    );
    if (saved?.id) {
      navigate(`/playlist/${saved.id}`, { replace: true });
    }
  };

  const handleDelete = () => {
    deletePlaylist(playlist.id);
    navigate("/playlists", { replace: true });
  };

  const songCount = playlist.songCount ?? normalizedSongs.length;
  const heroImage =
    playlist.image ||
    normalizedSongs[0]?.image ||
    "https://placehold.co/300x300/1F1F22/FFFFFF?text=Playlist";

  return (
    <div className="h-full w-full overflow-hidden bg-background relative">
      {/* Blurred Ambient Backdrop */}
      <div
        className="absolute inset-0 blur-3xl opacity-30 pointer-events-none"
        style={{
          backgroundImage: `url(${heroImage})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-background/90 to-background pointer-events-none" />

      {/* Main Content */}
      <div className="h-full w-full overflow-y-auto overflow-x-hidden relative z-10 pb-36 md:pb-24">
        <div className="max-w-5xl mx-auto px-4 md:px-8 pt-4">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-white backdrop-blur-md transition-colors cursor-pointer"
          >
            <MdArrowBack size={16} />
            Back
          </button>
        </div>

        {/* Hero Section */}
        <div className="px-4 py-4 flex flex-col items-center mt-2">
          <img
            src={heroImage}
            alt={playlist.name}
            className="w-32 h-32 sm:w-40 sm:h-40 md:w-48 md:h-48 rounded-2xl shadow-2xl object-cover border border-white/10"
          />

          <div className="mt-4 text-center w-full max-w-md space-y-1">
            <p className="text-[11px] text-primary font-semibold uppercase tracking-wider">
              {isCustom
                ? "Custom Playlist"
                : playlist.isMix
                ? "Made For You"
                : playlist.isShared
                ? "Shared Playlist"
                : "Playlist"}
            </p>
            <h1 className="text-2xl md:text-3xl font-display font-bold text-white leading-tight line-clamp-2">
              {cleanTitle(playlist.name)}
            </h1>
            {playlist.description && (
              <p className="text-xs md:text-sm text-gray-300 line-clamp-2">
                {playlist.description}
              </p>
            )}
            <p className="text-xs text-gray-400">
              {songCount} song{songCount === 1 ? "" : "s"}
            </p>
          </div>

          {/* Rename Inline Editor */}
          {isEditing && isCustom && (
            <form
              onSubmit={handleSaveEdit}
              className="mt-4 w-full max-w-md bg-surface/80 backdrop-blur-xl border border-primary/30 rounded-2xl p-4 space-y-3"
            >
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Playlist name"
                maxLength={60}
                autoFocus
                className="w-full bg-white/[0.05] border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
              />
              <input
                type="text"
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                placeholder="Description (optional)"
                maxLength={140}
                className="w-full bg-white/[0.05] border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-3.5 py-1.5 rounded-xl bg-white/10 text-xs font-semibold text-gray-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!editName.trim()}
                  className="px-4 py-1.5 rounded-xl bg-primary text-black text-xs font-bold cursor-pointer disabled:opacity-40"
                >
                  Save Changes
                </button>
              </div>
            </form>
          )}

          {/* Action Buttons Toolbar */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5 max-w-xl">
            <button
              onClick={handlePlayAll}
              disabled={normalizedSongs.length === 0}
              className="flex items-center justify-center bg-primary hover:bg-green-400 disabled:opacity-40 text-black w-12 h-12 rounded-full shadow-lg cursor-pointer transition-transform hover:scale-105"
              aria-label="Play playlist"
            >
              <MdPlayArrow size={28} />
            </button>

            <button
              onClick={handleShufflePlay}
              disabled={normalizedSongs.length === 0}
              className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white px-4 py-2.5 rounded-full text-xs md:text-sm font-semibold cursor-pointer"
            >
              <MdShuffle size={17} />
              Shuffle
            </button>

            <button
              onClick={() => addMultipleToQueue(normalizedSongs, "playlist tracks")}
              disabled={normalizedSongs.length === 0}
              className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white px-4 py-2.5 rounded-full text-xs md:text-sm font-semibold cursor-pointer"
            >
              <MdQueueMusic size={17} />
              Queue
            </button>

            {playlist.isShared ? (
              <button
                onClick={handleSaveShared}
                className="flex items-center gap-1.5 bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30 px-4 py-2.5 rounded-full text-xs md:text-sm font-semibold cursor-pointer"
              >
                <MdLibraryAdd size={17} />
                Save to Library
              </button>
            ) : (
              <button
                onClick={() => duplicatePlaylist(playlist)}
                className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white px-4 py-2.5 rounded-full text-xs md:text-sm font-semibold cursor-pointer"
                title="Duplicate to Your Library"
              >
                <MdContentCopy size={16} />
                Duplicate
              </button>
            )}

            <button
              onClick={handleShare}
              disabled={normalizedSongs.length === 0}
              className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white px-4 py-2.5 rounded-full text-xs md:text-sm font-semibold cursor-pointer"
              title="Share Playlist Link"
            >
              <MdShare size={16} />
              Share
            </button>

            {isCustom && (
              <>
                <button
                  onClick={handleOpenEdit}
                  className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  aria-label="Rename playlist"
                  title="Edit name & description"
                >
                  <MdEdit size={18} />
                </button>
                <button
                  onClick={handleDelete}
                  className="p-2.5 rounded-full bg-white/10 hover:bg-red-500/20 text-gray-300 hover:text-red-400 cursor-pointer"
                  aria-label="Delete playlist"
                  title="Delete playlist"
                >
                  <MdDeleteOutline size={18} />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Songs List */}
        <div className="max-w-5xl mx-auto px-3 md:px-6 mt-4">
          {isCustom && normalizedSongs.length > 1 && (
            <p className="text-[11px] text-gray-500 mb-2 px-2">
              Tip: Drag the handle on the left to reorder tracks.
            </p>
          )}

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={(playlist.songs || []).map((s, idx) => `${s.id}-${idx}`)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-1">
                {playlist.songs?.map((song, index) => (
                  <SortablePlaylistTrackRow
                    key={`${song.id}-${index}`}
                    song={song}
                    index={index}
                    isCustom={isCustom}
                    cleanTitle={cleanTitle}
                    resolvedDuration={durationMap[String(song.id)]}
                    onPlay={handlePlaySong}
                    onRemove={(songId) => removeFromPlaylist(playlist.id, songId)}
                    onOpenMenu={(s, rect) =>
                      setMenuState({
                        open: true,
                        song: normalizeSong(s),
                        rect,
                      })
                    }
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>

          {(!playlist.songs || playlist.songs.length === 0) && (
            <div className="text-center py-12 text-gray-500">
              No songs in this playlist yet. Use the &ldquo;⋮&rdquo; menu on any track to add songs here.
            </div>
          )}
        </div>
      </div>

      <SongContextMenu
        songData={menuState.song}
        isOpen={menuState.open}
        anchorRect={menuState.rect}
        onClose={() => setMenuState({ open: false, song: null, rect: null })}
      />
    </div>
  );
};

export default PlaylistDetail;
