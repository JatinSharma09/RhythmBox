import React, { useEffect, useState, useContext } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { PlayerContext } from "../context/PlayerContext";
import api from "../services/apiClient";
import { normalizeSong, extractImageUrl } from "../utils/songUtils";
import SongContextMenu from "../components/SongContextMenu";
import {
  MdArrowBack,
  MdPlayArrow,
  MdShuffle,
  MdQueueMusic,
  MdMoreVert,
  MdVerified,
} from "react-icons/md";
import { FaSpinner } from "react-icons/fa";

const formatDuration = (sec) => {
  const n = Number(sec) || 0;
  if (n <= 0) return "";
  const mins = Math.floor(n / 60);
  const rem = Math.floor(n % 60);
  return `${mins}:${rem.toString().padStart(2, "0")}`;
};

const formatCount = (num) => {
  const n = Number(num);
  if (!n || isNaN(n)) return null;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
};

const ArtistDetail = () => {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { playSong, setQueue, addMultipleToQueue, cleanTitle } = useContext(PlayerContext);

  const [artist, setArtist] = useState(location.state?.artist || null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [menuState, setMenuState] = useState({ open: false, song: null, rect: null });

  useEffect(() => {
    if (!id) return;
    let mounted = true;
    setLoading(true);
    setError(null);

    api
      .getArtist(id)
      .then((data) => {
        if (!mounted) return;
        if (data) {
          setArtist(data);
        } else if (!location.state?.artist) {
          setError("Artist details could not be found.");
        }
      })
      .catch((err) => {
        if (mounted && !location.state?.artist) {
          setError(err.message || "Failed to load artist");
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [id, location.state?.artist]);

  const topSongsRaw = artist?.topSongs || artist?.songs || [];
  const topSongs = topSongsRaw.map(normalizeSong).filter((s) => s && s.url);
  const topAlbums = artist?.topAlbums || artist?.albums || [];
  const singles = artist?.singles || [];
  const artistImage =
    extractImageUrl(artist) ||
    "https://placehold.co/320x320/1F1F22/FFFFFF?text=Artist";

  const handlePlayAll = () => {
    if (topSongs.length === 0) return;
    setQueue(topSongs);
    playSong(topSongs[0], {}, 0);
  };

  const handleShuffleAll = () => {
    if (topSongs.length === 0) return;
    const shuffled = [...topSongs].sort(() => Math.random() - 0.5);
    setQueue(shuffled);
    playSong(shuffled[0], {}, 0);
  };

  const handleQueueAll = () => {
    if (topSongs.length === 0) return;
    addMultipleToQueue(topSongs, "artist top tracks");
  };

  if (loading && !artist) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-white p-6">
        <FaSpinner className="animate-spin text-primary text-4xl mb-4" />
        <p className="text-gray-400 text-sm">Loading artist profile...</p>
      </div>
    );
  }

  if (error && !artist) {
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

  const followers = formatCount(artist?.followerCount || artist?.fanCount);

  return (
    <div className="min-h-full bg-background relative overflow-x-hidden pb-36 md:pb-28">
      {/* Blurred Ambient Hero Backdrop */}
      <div
        className="absolute inset-x-0 top-0 h-80 md:h-96 blur-3xl opacity-35 pointer-events-none"
        style={{
          backgroundImage: `url(${artistImage})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      />
      <div className="absolute inset-x-0 top-0 h-80 md:h-96 bg-gradient-to-b from-black/40 via-background/80 to-background pointer-events-none" />

      <div className="relative z-10 max-w-6xl mx-auto px-4 md:px-8 pt-4 space-y-8">
        {/* Back Navigation */}
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-white backdrop-blur-md transition-colors cursor-pointer"
        >
          <MdArrowBack size={16} />
          Back
        </button>

        {/* Artist Hero Section */}
        <div className="flex flex-col md:flex-row items-center md:items-end gap-6 text-center md:text-left">
          <img
            src={artistImage}
            alt={artist?.name || "Artist"}
            className="w-36 h-36 sm:w-44 sm:h-44 md:w-52 md:h-52 rounded-full object-cover shadow-2xl border-2 border-white/15 bg-white/5 flex-shrink-0"
          />

          <div className="flex-1 min-w-0 space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/15 border border-primary/25 text-primary text-xs font-semibold">
              {artist?.isVerified && <MdVerified size={14} />}
              <span>{artist?.dominantType ? `${artist.dominantType} Artist` : "Artist"}</span>
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl font-display font-bold text-white tracking-tight truncate">
              {cleanTitle(artist?.name || artist?.title || "Artist")}
            </h1>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 text-xs md:text-sm text-gray-300">
              {followers && <span>{followers} Listeners</span>}
              {artist?.dominantLanguage && (
                <>
                  <span className="text-gray-600">•</span>
                  <span className="capitalize">{artist.dominantLanguage}</span>
                </>
              )}
              {topSongs.length > 0 && (
                <>
                  <span className="text-gray-600">•</span>
                  <span>{topSongs.length} Popular Tracks</span>
                </>
              )}
            </div>

            {/* Action Controls */}
            {topSongs.length > 0 && (
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-2">
                <button
                  onClick={handlePlayAll}
                  className="flex items-center gap-2 bg-primary hover:bg-green-400 text-black px-6 py-2.5 rounded-full text-sm font-bold shadow-lg shadow-primary/20 transition-all cursor-pointer"
                >
                  <MdPlayArrow size={22} />
                  Play Top Songs
                </button>
                <button
                  onClick={handleShuffleAll}
                  className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-5 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer"
                >
                  <MdShuffle size={18} />
                  Shuffle
                </button>
                <button
                  onClick={handleQueueAll}
                  className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-4 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer"
                >
                  <MdQueueMusic size={18} />
                  Add to Queue
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Loading indicator for partial refresh */}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-gray-400">
            <FaSpinner className="animate-spin text-primary" />
            <span>Refreshing discography...</span>
          </div>
        )}

        {/* Popular Tracks Section */}
        {topSongs.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-xl md:text-2xl font-display font-bold text-white">
              Popular Tracks
            </h2>
            <div className="bg-surface/40 backdrop-blur-xl border border-white/5 rounded-2xl divide-y divide-white/5 overflow-hidden">
              {topSongs.map((song, idx) => (
                <div
                  key={`${song.id}-${idx}`}
                  onClick={() => playSong(song)}
                  className="grid grid-cols-[28px_44px_1fr_auto] gap-3 items-center px-3 md:px-4 py-2.5 hover:bg-white/[0.05] transition-colors cursor-pointer group"
                >
                  <span className="text-xs font-mono text-gray-500 group-hover:text-primary text-center">
                    {idx + 1}
                  </span>

                  <img
                    src={song.image}
                    alt={cleanTitle(song.title)}
                    className="w-11 h-11 rounded-lg object-cover bg-white/5"
                    loading="lazy"
                  />

                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate group-hover:text-primary transition-colors">
                      {cleanTitle(song.title)}
                    </p>
                    <p className="text-xs text-gray-400 truncate">
                      {song.album && song.album !== "RhythmBox" ? (
                        <span
                          onClick={(e) => {
                            if (song.albumId) {
                              e.stopPropagation();
                              navigate(`/album/${song.albumId}`);
                            }
                          }}
                          className={song.albumId ? "hover:text-white hover:underline" : ""}
                        >
                          {cleanTitle(song.album)}
                        </span>
                      ) : (
                        song.artist
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500 tabular-nums hidden sm:inline">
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
              ))}
            </div>
          </section>
        )}

        {/* Top Albums Section */}
        {topAlbums.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-xl md:text-2xl font-display font-bold text-white">
              Albums
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {topAlbums.map((album) => {
                const img =
                  extractImageUrl(album) ||
                  "https://placehold.co/170x170/222222/FFFFFF?text=Album";
                return (
                  <div
                    key={album.id}
                    onClick={() =>
                      navigate(`/album/${album.id}`, { state: { album } })
                    }
                    className="group bg-surface/60 hover:bg-white/[0.06] border border-white/5 rounded-2xl p-3 cursor-pointer transition-all hover:-translate-y-1"
                  >
                    <div className="aspect-square rounded-xl overflow-hidden bg-white/5 mb-3">
                      <img
                        src={img}
                        alt={album.name || album.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    </div>
                    <h3 className="text-sm font-semibold text-white truncate group-hover:text-primary transition-colors">
                      {cleanTitle(album.name || album.title)}
                    </h3>
                    <p className="text-xs text-gray-400 truncate mt-0.5">
                      {album.year || "Album"}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Singles Section */}
        {singles.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-xl md:text-2xl font-display font-bold text-white">
              Singles & EPs
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {singles.map((single) => {
                const img =
                  extractImageUrl(single) ||
                  "https://placehold.co/170x170/222222/FFFFFF?text=Single";
                return (
                  <div
                    key={single.id}
                    onClick={() =>
                      navigate(`/album/${single.id}`, { state: { album: single } })
                    }
                    className="group bg-surface/60 hover:bg-white/[0.06] border border-white/5 rounded-2xl p-3 cursor-pointer transition-all hover:-translate-y-1"
                  >
                    <div className="aspect-square rounded-xl overflow-hidden bg-white/5 mb-3">
                      <img
                        src={img}
                        alt={single.name || single.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    </div>
                    <h3 className="text-sm font-semibold text-white truncate group-hover:text-primary transition-colors">
                      {cleanTitle(single.name || single.title)}
                    </h3>
                    <p className="text-xs text-gray-400 truncate mt-0.5">
                      {single.year || "Single"}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Artist Bio if available */}
        {Array.isArray(artist?.bio) && artist.bio.length > 0 && (
          <section className="bg-surface/40 border border-white/5 rounded-2xl p-5 md:p-6 space-y-2">
            <h2 className="text-lg font-bold text-white">About</h2>
            <div className="text-xs md:text-sm text-gray-300 leading-relaxed space-y-2">
              {artist.bio.map((entry, idx) => (
                <p key={idx}>{entry.text || entry}</p>
              ))}
            </div>
          </section>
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

export default ArtistDetail;
