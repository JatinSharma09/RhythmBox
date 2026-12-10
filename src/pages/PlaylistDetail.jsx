import React, { useContext, useEffect, useState, useMemo, useRef, useSyncExternalStore } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { PlayerContext } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import api from "../services/apiClient";
import offlineDownloads from "../services/offlineDownloads";
import { normalizeSong, parseDurationSeconds } from "../utils/songUtils";
import { decodePlaylistFromParam, sharePlaylist } from "../utils/playlistShare";
import SongContextMenu from "../components/SongContextMenu";
import MediaHeroHeader from "../components/MediaHeroHeader";
import LivingEqualizer from "../components/LivingEqualizer";
import SafeImage from "../components/SafeImage";
import { getInteractiveProps } from "../utils/a11y";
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
  MdDownloadForOffline,
  MdOfflinePin,
} from "react-icons/md";

const SortablePlaylistTrackRow = ({
  song,
  index,
  isCustom,
  isActive,
  isPlaying,
  isDownloaded,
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
    (typeof song.image === "string" ? song.image : "");

  const activatePlay = () => {
    if (!isDragging) onPlay(song);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...getInteractiveProps(activatePlay, `Play ${title} by ${artist}`)}
      onClick={activatePlay}
      className={`flex items-center gap-3 p-2.5 rounded-xl cursor-pointer transition-colors group ${
        isActive ? "bg-primary/12" : "hover:bg-tint active:bg-tint-hover"
      }`}
    >
      {isCustom && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          aria-label="Drag to reorder track"
          className="p-1 text-ink-subtle hover:text-ink cursor-grab active:cursor-grabbing touch-none flex-shrink-0"
        >
          <MdDragHandle size={20} />
        </button>
      )}

      <div className="relative w-11 h-11 rounded-lg overflow-hidden bg-tint flex-shrink-0">
        <SafeImage
          src={img}
          alt={title}
          iconSize={16}
          className="w-full h-full object-cover"
          loading="lazy"
        />
        {isActive && (
          <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-primary">
            <LivingEqualizer isPlaying={isPlaying} />
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <p
          className={`text-sm font-medium truncate transition-colors ${
            isActive ? "text-primary font-semibold" : "text-ink group-hover:text-primary"
          }`}
        >
          {title}
        </p>
        <p className="text-ink-muted text-xs truncate">{artist}</p>
      </div>

      <div className="flex items-center gap-1.5 flex-shrink-0">
        {isDownloaded && (
          <MdOfflinePin
            size={16}
            className="text-primary flex-shrink-0"
            title="Downloaded for offline playback"
            aria-label="Downloaded for offline playback"
          />
        )}
        {(() => {
          const dur = parseDurationSeconds(song.duration) || resolvedDuration || 0;
          return (
            <span className="text-ink-subtle text-xs tabular-nums hidden sm:inline">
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
            className="p-1.5 rounded-full text-ink-subtle hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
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
          className="p-1.5 rounded-full text-ink-muted hover:text-ink hover:bg-tint-hover transition-colors cursor-pointer"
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
    currentSong,
    isPlaying,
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
  const downloadedIds = useSyncExternalStore(
    offlineDownloads.subscribeDownloadedIds,
    offlineDownloads.getDownloadedIdsSnapshot
  );
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState({ done: 0, total: 0 });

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
      <div className="flex flex-col items-center justify-center h-full text-ink p-6">
        <FaSpinner className="animate-spin text-primary text-4xl mb-4" />
        <p className="text-ink-muted text-sm">Loading playlist...</p>
      </div>
    );
  }

  if (error || !playlist) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-ink p-6 text-center">
        <p className="text-ink-muted mb-4">{error || "Playlist not found"}</p>
        <button
          onClick={() => navigate(-1)}
          className="px-4 py-2 rounded-full bg-tint hover:bg-tint-hover border border-line text-sm text-ink cursor-pointer"
        >
          Go back
        </button>
      </div>
    );
  }

  const normalizedSongs = (playlist.songs || []).map(normalizeSong).filter((s) => s && s.url);
  const allDownloaded =
    normalizedSongs.length > 0 &&
    normalizedSongs.every((s) => downloadedIds.has(String(s.id)));

  const handleDownloadAll = async () => {
    if (normalizedSongs.length === 0 || isDownloadingAll) return;
    const missing = normalizedSongs.filter((s) => !offlineDownloads.isDownloaded(s.id));
    if (missing.length === 0) {
      addToast("All playlist tracks are already saved offline", "info");
      return;
    }

    setIsDownloadingAll(true);
    setDownloadProgress({ done: 0, total: missing.length });
    let completed = 0;

    for (let i = 0; i < missing.length; i++) {
      try {
        await offlineDownloads.downloadTrack(missing[i]);
        completed++;
      } catch {
        // Continue downloading remaining tracks
      }
      setDownloadProgress({ done: i + 1, total: missing.length });
    }

    setIsDownloadingAll(false);
    addToast(
      completed > 0
        ? `Downloaded ${completed} track${completed === 1 ? "" : "s"} for offline playback`
        : "Could not download tracks right now",
      completed > 0 ? "success" : "error"
    );
  };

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
    <div className="min-h-full w-full overflow-y-auto overflow-x-hidden bg-background relative pb-44 md:pb-28">
      <div className="max-w-5xl mx-auto px-4 md:px-8 pt-2 space-y-6">
        <MediaHeroHeader
          image={heroImage}
          alt={playlist.name}
          eyebrow={
            isCustom
              ? "Custom Playlist"
              : playlist.isMix
              ? "Made For You"
              : playlist.isShared
              ? "Shared Playlist"
              : "Playlist"
          }
          title={cleanTitle(playlist.name)}
          description={playlist.description}
          meta={<span>{songCount} song{songCount === 1 ? "" : "s"}</span>}
          actions={
            <>
              <button
                onClick={handlePlayAll}
                disabled={normalizedSongs.length === 0}
                className="flex items-center gap-2 bg-primary hover:opacity-90 disabled:opacity-40 text-on-primary px-6 py-2.5 rounded-full text-sm font-bold shadow-lg shadow-primary/20 cursor-pointer transition-transform hover:scale-105"
                aria-label="Play playlist"
              >
                <MdPlayArrow size={22} />
                Play
              </button>

              <button
                onClick={handleShufflePlay}
                disabled={normalizedSongs.length === 0}
                className="flex items-center gap-1.5 bg-tint hover:bg-tint-hover border border-line disabled:opacity-40 text-ink px-4 py-2.5 rounded-full text-xs md:text-sm font-semibold cursor-pointer transition-colors"
              >
                <MdShuffle size={17} />
                Shuffle
              </button>

              <button
                onClick={() => addMultipleToQueue(normalizedSongs, "playlist tracks")}
                disabled={normalizedSongs.length === 0}
                className="flex items-center gap-1.5 bg-tint hover:bg-tint-hover border border-line disabled:opacity-40 text-ink px-4 py-2.5 rounded-full text-xs md:text-sm font-semibold cursor-pointer transition-colors"
              >
                <MdQueueMusic size={17} />
                Queue
              </button>

              <button
                type="button"
                onClick={handleDownloadAll}
                disabled={normalizedSongs.length === 0 || isDownloadingAll}
                className="flex items-center gap-1.5 bg-tint hover:bg-tint-hover border border-line disabled:opacity-50 text-ink px-4 py-2.5 rounded-full text-xs md:text-sm font-semibold cursor-pointer transition-colors"
                title={allDownloaded ? "All tracks saved offline" : "Download all tracks for offline playback"}
              >
                {allDownloaded ? (
                  <MdOfflinePin size={17} className="text-primary" />
                ) : (
                  <MdDownloadForOffline size={17} className="text-primary" />
                )}
                <span>
                  {isDownloadingAll
                    ? `Downloading ${downloadProgress.done}/${downloadProgress.total}`
                    : allDownloaded
                    ? "Offline Ready"
                    : "Download All"}
                </span>
              </button>

              {playlist.isShared ? (
                <button
                  onClick={handleSaveShared}
                  className="flex items-center gap-1.5 bg-primary/15 hover:bg-primary/25 text-primary border border-primary/30 px-4 py-2.5 rounded-full text-xs md:text-sm font-semibold cursor-pointer transition-colors"
                >
                  <MdLibraryAdd size={17} />
                  Save to Library
                </button>
              ) : (
                <button
                  onClick={() => duplicatePlaylist(playlist)}
                  className="flex items-center gap-1.5 bg-tint hover:bg-tint-hover border border-line text-ink px-4 py-2.5 rounded-full text-xs md:text-sm font-semibold cursor-pointer transition-colors"
                  title="Duplicate to Your Library"
                >
                  <MdContentCopy size={16} />
                  Duplicate
                </button>
              )}

              <button
                onClick={handleShare}
                disabled={normalizedSongs.length === 0}
                className="flex items-center gap-1.5 bg-tint hover:bg-tint-hover border border-line disabled:opacity-40 text-ink px-4 py-2.5 rounded-full text-xs md:text-sm font-semibold cursor-pointer transition-colors"
                title="Share Playlist Link"
              >
                <MdShare size={16} />
                Share
              </button>

              {isCustom && (
                <>
                  <button
                    onClick={handleOpenEdit}
                    className="p-2.5 rounded-full bg-tint hover:bg-tint-hover border border-line text-ink cursor-pointer transition-colors"
                    aria-label="Rename playlist"
                    title="Edit name & description"
                  >
                    <MdEdit size={18} />
                  </button>
                  <button
                    onClick={handleDelete}
                    className="p-2.5 rounded-full bg-tint hover:bg-red-500/15 border border-line text-ink-muted hover:text-red-500 cursor-pointer transition-colors"
                    aria-label="Delete playlist"
                    title="Delete playlist"
                  >
                    <MdDeleteOutline size={18} />
                  </button>
                </>
              )}
            </>
          }
        />

        {/* Rename Inline Editor */}
        {isEditing && isCustom && (
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rb-panel border border-primary/40 rounded-2xl p-4 space-y-3 shadow-xl"
          >
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Playlist name"
              maxLength={60}
              autoFocus
              className="w-full bg-tint border border-line rounded-xl px-3.5 py-2 text-sm text-ink focus:outline-none focus:border-primary/50"
            />
            <input
              type="text"
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              placeholder="Description (optional)"
              maxLength={140}
              className="w-full bg-tint border border-line rounded-xl px-3.5 py-2 text-sm text-ink focus:outline-none focus:border-primary/50"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-3.5 py-1.5 rounded-xl bg-tint hover:bg-tint-hover text-xs font-semibold text-ink-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!editName.trim()}
                className="px-4 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Save Changes
              </button>
            </div>
          </form>
        )}

        {/* Songs List */}
        <div className="content-auto">
          {isCustom && normalizedSongs.length > 1 && (
            <p className="text-[11px] text-ink-subtle mb-2 px-2">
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
              <div className="rb-card rounded-2xl divide-y divide-line overflow-hidden">
                {playlist.songs?.map((song, index) => (
                  <SortablePlaylistTrackRow
                    key={`${song.id}-${index}`}
                    song={song}
                    index={index}
                    isCustom={isCustom}
                    isActive={currentSong?.id && String(currentSong.id) === String(song.id)}
                    isPlaying={isPlaying}
                    isDownloaded={downloadedIds.has(String(song.id))}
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
            <div className="text-center py-12 text-ink-muted rb-card rounded-2xl">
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
