import React, { useEffect, useState, useContext } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { PlayerContext } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import api from "../services/apiClient";
import offlineDownloads from "../services/offlineDownloads";
import { normalizeSong, extractImageUrl, extractArtistName, extractArtistId } from "../utils/songUtils";
import SongContextMenu from "../components/SongContextMenu";
import MediaHeroHeader from "../components/MediaHeroHeader";
import LivingEqualizer from "../components/LivingEqualizer";
import { getInteractiveProps } from "../utils/a11y";
import {
  MdPlayArrow,
  MdShuffle,
  MdQueueMusic,
  MdMoreVert,
  MdDownloadForOffline,
  MdOfflinePin,
} from "react-icons/md";
import { FaSpinner } from "react-icons/fa";

const formatDuration = (sec) => {
  const n = Number(sec) || 0;
  if (n <= 0) return "";
  const mins = Math.floor(n / 60);
  const rem = Math.floor(n % 60);
  return `${mins}:${rem.toString().padStart(2, "0")}`;
};

const formatTotalDuration = (songs) => {
  const totalSec = songs.reduce((sum, s) => sum + (Number(s.duration) || 0), 0);
  if (totalSec <= 0) return null;
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (hrs > 0) return `${hrs} hr ${mins} min`;
  return `${mins} min`;
};

const AlbumDetail = () => {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { playSong, setQueue, addMultipleToQueue, cleanTitle, currentSong, isPlaying } =
    useContext(PlayerContext);

  const [album, setAlbum] = useState(location.state?.album || null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [menuState, setMenuState] = useState({ open: false, song: null, rect: null });
  const [downloadSnapshot, setDownloadSnapshot] = useState(() => offlineDownloads.getSnapshot());
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);

  useEffect(() => {
    return offlineDownloads.subscribe(setDownloadSnapshot);
  }, []);

  useEffect(() => {
    if (!id) return;
    let mounted = true;
    setLoading(true);
    setError(null);

    api
      .getAlbum(id)
      .then((data) => {
        if (!mounted) return;
        if (data) {
          setAlbum(data);
        } else if (!location.state?.album) {
          setError("Album could not be found.");
        }
      })
      .catch((err) => {
        if (mounted && !location.state?.album) {
          setError(err.message || "Failed to load album");
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [id, location.state?.album]);

  const rawSongs = album?.songs || [];
  const songs = rawSongs.map(normalizeSong).filter((s) => s && s.url);
  const albumImage =
    extractImageUrl(album) ||
    songs[0]?.image ||
    "https://placehold.co/320x320/1F1F22/FFFFFF?text=Album";
  const artistName = extractArtistName(album) !== "Unknown Artist"
    ? extractArtistName(album)
    : songs[0]?.artist || "Various Artists";
  const artistId = extractArtistId(album) || songs[0]?.artistId || "";

  const handlePlayAll = () => {
    if (songs.length === 0) return;
    setQueue(songs);
    playSong(songs[0], {}, 0);
  };

  const handleShuffleAll = () => {
    if (songs.length === 0) return;
    const shuffled = [...songs].sort(() => Math.random() - 0.5);
    setQueue(shuffled);
    playSong(shuffled[0], {}, 0);
  };

  const handleQueueAlbum = () => {
    if (songs.length === 0) return;
    addMultipleToQueue(songs, "album tracks");
  };

  const handleDownloadAlbum = async () => {
    if (songs.length === 0 || isDownloadingAll) return;
    setIsDownloadingAll(true);
    let completed = 0;
    addToast(`Downloading ${songs.length} album tracks...`, "info");
    for (const s of songs) {
      if (!offlineDownloads.isDownloaded(s.id)) {
        try {
          await offlineDownloads.downloadTrack(s);
          completed++;
        } catch {
          // Continue remaining tracks
        }
      }
    }
    setIsDownloadingAll(false);
    addToast(
      completed > 0 ? `Downloaded ${completed} track${completed > 1 ? "s" : ""} for offline playback` : "All album tracks already saved offline",
      "success"
    );
  };

  const handleArtistClick = async () => {
    if (artistId) {
      navigate(`/artist/${artistId}`);
      return;
    }
    try {
      const resolved = await api.resolveArtistByName(artistName);
      if (resolved?.id) {
        navigate(`/artist/${resolved.id}`, { state: { artist: resolved } });
      }
    } catch {
      // Ignore
    }
  };

  if (loading && !album) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-ink p-6">
        <FaSpinner className="animate-spin text-primary text-4xl mb-4" />
        <p className="text-ink-muted text-sm">Loading album...</p>
      </div>
    );
  }

  if (error && !album) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-ink p-6 text-center">
        <p className="text-ink-muted mb-4">{error}</p>
        <button
          onClick={() => navigate(-1)}
          className="px-4 py-2 rounded-full bg-tint hover:bg-tint-hover border border-line text-sm font-medium text-ink cursor-pointer"
        >
          Go back
        </button>
      </div>
    );
  }

  const totalRuntime = formatTotalDuration(songs);

  return (
    <div className="min-h-full bg-background relative overflow-x-hidden pb-44 md:pb-28">
      <div className="max-w-6xl mx-auto px-4 md:px-8 pt-2 space-y-8">
        <MediaHeroHeader
          image={albumImage}
          alt={album?.name || album?.title || "Album"}
          eyebrow={album?.type || "Album"}
          title={cleanTitle(album?.name || album?.title || "Album")}
          meta={
            <>
              <button
                type="button"
                onClick={handleArtistClick}
                className="font-semibold text-ink hover:text-primary hover:underline transition-colors cursor-pointer"
              >
                {artistName}
              </button>
              {album?.year && (
                <>
                  <span className="text-ink-subtle">•</span>
                  <span>{album.year}</span>
                </>
              )}
              {songs.length > 0 && (
                <>
                  <span className="text-ink-subtle">•</span>
                  <span>
                    {songs.length} song{songs.length === 1 ? "" : "s"}
                  </span>
                </>
              )}
              {totalRuntime && (
                <>
                  <span className="text-ink-subtle">•</span>
                  <span>{totalRuntime}</span>
                </>
              )}
            </>
          }
          actions={
            songs.length > 0 && (
              <>
                <button
                  onClick={handlePlayAll}
                  className="flex items-center gap-2 bg-primary hover:opacity-90 text-on-primary px-6 py-2.5 rounded-full text-sm font-bold shadow-lg shadow-primary/20 transition-transform hover:scale-105 cursor-pointer"
                >
                  <MdPlayArrow size={22} />
                  Play Album
                </button>
                <button
                  onClick={handleShuffleAll}
                  className="flex items-center gap-2 bg-tint hover:bg-tint-hover border border-line text-ink px-5 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer"
                >
                  <MdShuffle size={18} />
                  Shuffle
                </button>
                <button
                  onClick={handleQueueAlbum}
                  className="flex items-center gap-2 bg-tint hover:bg-tint-hover border border-line text-ink px-4 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer"
                >
                  <MdQueueMusic size={18} />
                  Add to Queue
                </button>
                <button
                  onClick={handleDownloadAlbum}
                  disabled={isDownloadingAll}
                  className="flex items-center gap-2 bg-tint hover:bg-tint-hover border border-line text-ink px-4 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <MdDownloadForOffline size={18} className="text-primary" />
                  {isDownloadingAll ? "Downloading..." : "Download Album"}
                </button>
              </>
            )
          }
        />

        {/* Tracklist Section */}
        <section className="space-y-3 content-auto">
          {loading && songs.length === 0 ? (
            <div className="flex items-center justify-center py-12 text-ink-muted gap-2">
              <FaSpinner className="animate-spin text-primary" />
              <span>Loading tracks...</span>
            </div>
          ) : songs.length > 0 ? (
            <div className="rb-card rounded-2xl divide-y divide-line overflow-hidden">
              {songs.map((song, idx) => {
                const isDone = downloadSnapshot.downloads?.some(
                  (d) => String(d.id) === String(song.id)
                );
                const isActive =
                  currentSong?.id && String(currentSong.id) === String(song.id);
                const handlePlayTrack = () => {
                  setQueue(songs);
                  playSong(song, {}, idx);
                };
                return (
                  <div
                    key={`${song.id}-${idx}`}
                    {...getInteractiveProps(handlePlayTrack, `Play ${cleanTitle(song.title)}`)}
                    onClick={handlePlayTrack}
                    className={`grid grid-cols-[28px_1fr_auto] gap-3 items-center px-3 md:px-5 py-3 transition-colors cursor-pointer group ${
                      isActive ? "bg-primary/12" : "hover:bg-tint"
                    }`}
                  >
                    <span className="text-xs font-mono text-ink-subtle group-hover:text-primary flex items-center justify-center">
                      {isActive ? (
                        <LivingEqualizer isPlaying={isPlaying} className="text-primary h-3 w-3" />
                      ) : (
                        idx + 1
                      )}
                    </span>

                    <div className="min-w-0">
                      <p
                        className={`text-sm font-semibold truncate transition-colors ${
                          isActive ? "text-primary" : "text-ink group-hover:text-primary"
                        }`}
                      >
                        {cleanTitle(song.title)}
                      </p>
                      <p className="text-xs text-ink-muted truncate mt-0.5">
                        {song.artist}
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                      {isDone && (
                        <MdOfflinePin
                          size={16}
                          className="text-primary flex-shrink-0"
                          title="Downloaded for offline playback"
                        />
                      )}
                      <span className="text-xs text-ink-subtle tabular-nums">
                        {formatDuration(song.duration)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenuState({
                            open: true,
                            song,
                            rect: e.currentTarget.getBoundingClientRect(),
                          });
                        }}
                        aria-label={`Options for ${cleanTitle(song.title)}`}
                        className="p-1.5 rounded-full text-ink-muted hover:text-ink hover:bg-tint-hover transition-colors cursor-pointer"
                      >
                        <MdMoreVert size={18} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 text-ink-muted rb-card rounded-2xl">
              No tracks available for this album.
            </div>
          )}
        </section>

        {/* Copyright / Label */}
        {album?.description && (
          <p className="text-xs text-ink-subtle leading-relaxed">{album.description}</p>
        )}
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

export default AlbumDetail;
