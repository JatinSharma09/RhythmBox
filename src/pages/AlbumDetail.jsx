import React, { useEffect, useState, useContext } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { PlayerContext } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import api from "../services/apiClient";
import offlineDownloads from "../services/offlineDownloads";
import { normalizeSong, extractImageUrl, extractArtistName, extractArtistId } from "../utils/songUtils";
import SongContextMenu from "../components/SongContextMenu";
import {
  MdArrowBack,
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
  const { playSong, setQueue, addMultipleToQueue, cleanTitle } = useContext(PlayerContext);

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
      <div className="flex flex-col items-center justify-center h-full text-white p-6">
        <FaSpinner className="animate-spin text-primary text-4xl mb-4" />
        <p className="text-gray-400 text-sm">Loading album...</p>
      </div>
    );
  }

  if (error && !album) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-white p-6 text-center">
        <p className="text-gray-400 mb-4">{error}</p>
        <button
          onClick={() => navigate(-1)}
          className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-sm font-medium text-white cursor-pointer"
        >
          Go back
        </button>
      </div>
    );
  }

  const totalRuntime = formatTotalDuration(songs);

  return (
    <div className="min-h-full bg-background relative overflow-x-hidden pb-36 md:pb-28">
      {/* Blurred Ambient Artwork Backdrop */}
      <div
        className="absolute inset-x-0 top-0 h-80 md:h-96 blur-3xl opacity-35 pointer-events-none"
        style={{
          backgroundImage: `url(${albumImage})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      />
      <div className="absolute inset-x-0 top-0 h-80 md:h-96 bg-gradient-to-b from-black/40 via-background/80 to-background pointer-events-none" />

      <div className="relative z-10 max-w-6xl mx-auto px-4 md:px-8 pt-4 space-y-8">
        {/* Back Button */}
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-white backdrop-blur-md transition-colors cursor-pointer"
        >
          <MdArrowBack size={16} />
          Back
        </button>

        {/* Album Hero Section */}
        <div className="flex flex-col md:flex-row items-center md:items-end gap-6 text-center md:text-left">
          <img
            src={albumImage}
            alt={album?.name || album?.title || "Album"}
            className="w-40 h-40 sm:w-48 sm:h-48 md:w-56 md:h-56 rounded-2xl object-cover shadow-2xl border border-white/15 bg-white/5 flex-shrink-0"
          />

          <div className="flex-1 min-w-0 space-y-3">
            <span className="inline-block px-3 py-1 rounded-full bg-white/10 text-gray-300 text-xs font-semibold uppercase tracking-wider">
              {album?.type || "Album"}
            </span>

            <h1 className="text-2xl sm:text-4xl md:text-5xl font-display font-bold text-white tracking-tight line-clamp-2">
              {cleanTitle(album?.name || album?.title || "Album")}
            </h1>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 text-xs md:text-sm text-gray-300">
              <button
                type="button"
                onClick={handleArtistClick}
                className="font-semibold text-white hover:text-primary hover:underline transition-colors cursor-pointer"
              >
                {artistName}
              </button>
              {album?.year && (
                <>
                  <span className="text-gray-600">•</span>
                  <span>{album.year}</span>
                </>
              )}
              {songs.length > 0 && (
                <>
                  <span className="text-gray-600">•</span>
                  <span>
                    {songs.length} song{songs.length === 1 ? "" : "s"}
                  </span>
                </>
              )}
              {totalRuntime && (
                <>
                  <span className="text-gray-600">•</span>
                  <span>{totalRuntime}</span>
                </>
              )}
            </div>

            {/* Action Buttons */}
            {songs.length > 0 && (
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 pt-2">
                <button
                  onClick={handlePlayAll}
                  className="flex items-center gap-2 bg-primary hover:bg-green-400 text-black px-6 py-2.5 rounded-full text-sm font-bold shadow-lg shadow-primary/20 transition-all cursor-pointer"
                >
                  <MdPlayArrow size={22} />
                  Play Album
                </button>
                <button
                  onClick={handleShuffleAll}
                  className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-5 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer"
                >
                  <MdShuffle size={18} />
                  Shuffle
                </button>
                <button
                  onClick={handleQueueAlbum}
                  className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-4 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer"
                >
                  <MdQueueMusic size={18} />
                  Add to Queue
                </button>
                <button
                  onClick={handleDownloadAlbum}
                  disabled={isDownloadingAll}
                  className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-4 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <MdDownloadForOffline size={18} className="text-primary" />
                  {isDownloadingAll ? "Downloading..." : "Download Album"}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Tracklist Section */}
        <section className="space-y-3">
          {loading && songs.length === 0 ? (
            <div className="flex items-center justify-center py-12 text-gray-400 gap-2">
              <FaSpinner className="animate-spin text-primary" />
              <span>Loading tracks...</span>
            </div>
          ) : songs.length > 0 ? (
            <div className="bg-surface/40 backdrop-blur-xl border border-white/5 rounded-2xl divide-y divide-white/5 overflow-hidden">
              {songs.map((song, idx) => {
                const isDone = downloadSnapshot.downloads?.some(
                  (d) => String(d.id) === String(song.id)
                );
                return (
                  <div
                    key={`${song.id}-${idx}`}
                    onClick={() => {
                      setQueue(songs);
                      playSong(song, {}, idx);
                    }}
                    className="grid grid-cols-[28px_1fr_auto] gap-3 items-center px-3 md:px-5 py-3 hover:bg-white/[0.05] transition-colors cursor-pointer group"
                  >
                    <span className="text-xs font-mono text-gray-500 group-hover:text-primary text-center">
                      {idx + 1}
                    </span>

                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate group-hover:text-primary transition-colors">
                        {cleanTitle(song.title)}
                      </p>
                      <p className="text-xs text-gray-400 truncate mt-0.5">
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
                      <span className="text-xs text-gray-500 tabular-nums">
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
                        className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <MdMoreVert size={18} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 text-gray-500 bg-surface/30 rounded-2xl border border-white/5">
              No tracks available for this album.
            </div>
          )}
        </section>

        {/* Copyright / Label */}
        {album?.description && (
          <p className="text-xs text-gray-500 leading-relaxed">{album.description}</p>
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
