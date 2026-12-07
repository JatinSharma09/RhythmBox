import React, { useEffect, useState, useContext } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { PlayerContext } from "../context/PlayerContext";
import api from "../services/apiClient";
import { normalizeSong, extractImageUrl } from "../utils/songUtils";
import SongContextMenu from "../components/SongContextMenu";
import MediaHeroHeader from "../components/MediaHeroHeader";
import LivingEqualizer from "../components/LivingEqualizer";
import SafeImage from "../components/SafeImage";
import { getInteractiveProps } from "../utils/a11y";
import {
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
  const { playSong, setQueue, addMultipleToQueue, cleanTitle, currentSong, isPlaying } =
    useContext(PlayerContext);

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
      <div className="flex flex-col items-center justify-center h-full text-ink p-6">
        <FaSpinner className="animate-spin text-primary text-4xl mb-4" />
        <p className="text-ink-muted text-sm">Loading artist profile...</p>
      </div>
    );
  }

  if (error && !artist) {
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

  const followers = formatCount(artist?.followerCount || artist?.fanCount);

  return (
    <div className="min-h-full bg-background relative overflow-x-hidden pb-44 md:pb-28">
      <div className="max-w-6xl mx-auto px-4 md:px-8 pt-2 space-y-8">
        <MediaHeroHeader
          image={artistImage}
          alt={artist?.name || "Artist"}
          circular
          eyebrow={
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/15 border border-primary/25 text-primary text-xs font-semibold">
              {artist?.isVerified && <MdVerified size={14} />}
              <span>{artist?.dominantType ? `${artist.dominantType} Artist` : "Artist"}</span>
            </div>
          }
          title={cleanTitle(artist?.name || artist?.title || "Artist")}
          meta={
            <>
              {followers && <span>{followers} Listeners</span>}
              {artist?.dominantLanguage && (
                <>
                  <span className="text-ink-subtle">•</span>
                  <span className="capitalize">{artist.dominantLanguage}</span>
                </>
              )}
              {topSongs.length > 0 && (
                <>
                  <span className="text-ink-subtle">•</span>
                  <span>{topSongs.length} Popular Tracks</span>
                </>
              )}
            </>
          }
          actions={
            topSongs.length > 0 && (
              <>
                <button
                  onClick={handlePlayAll}
                  className="flex items-center gap-2 bg-primary hover:opacity-90 text-on-primary px-6 py-2.5 rounded-full text-sm font-bold shadow-lg shadow-primary/20 transition-transform hover:scale-105 cursor-pointer"
                >
                  <MdPlayArrow size={22} />
                  Play Top Songs
                </button>
                <button
                  onClick={handleShuffleAll}
                  className="flex items-center gap-2 bg-tint hover:bg-tint-hover border border-line text-ink px-5 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer"
                >
                  <MdShuffle size={18} />
                  Shuffle
                </button>
                <button
                  onClick={handleQueueAll}
                  className="flex items-center gap-2 bg-tint hover:bg-tint-hover border border-line text-ink px-4 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer"
                >
                  <MdQueueMusic size={18} />
                  Add to Queue
                </button>
              </>
            )
          }
        />

        {/* Loading indicator for partial refresh */}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <FaSpinner className="animate-spin text-primary" />
            <span>Refreshing discography...</span>
          </div>
        )}

        {/* Popular Tracks Section */}
        {topSongs.length > 0 && (
          <section className="space-y-4 content-auto">
            <h2 className="text-xl md:text-2xl font-display font-bold text-ink">
              Popular Tracks
            </h2>
            <div className="rb-card rounded-2xl divide-y divide-line overflow-hidden">
              {topSongs.map((song, idx) => {
                const isActive =
                  currentSong?.id && String(currentSong.id) === String(song.id);
                return (
                  <div
                    key={`${song.id}-${idx}`}
                    {...getInteractiveProps(() => playSong(song), `Play ${cleanTitle(song.title)}`)}
                    onClick={() => playSong(song)}
                    className={`grid grid-cols-[28px_44px_1fr_auto] gap-3 items-center px-3 md:px-4 py-2.5 transition-colors cursor-pointer group ${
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

                    <SafeImage
                      src={song.image}
                      alt={cleanTitle(song.title)}
                      iconSize={16}
                      className="w-11 h-11 rounded-lg object-cover bg-tint"
                      loading="lazy"
                    />

                    <div className="min-w-0">
                      <p
                        className={`text-sm font-semibold truncate transition-colors ${
                          isActive ? "text-primary" : "text-ink group-hover:text-primary"
                        }`}
                      >
                        {cleanTitle(song.title)}
                      </p>
                      <p className="text-xs text-ink-muted truncate">
                        {song.album && song.album !== "RhythmBox" ? (
                          <span
                            onClick={(e) => {
                              if (song.albumId) {
                                e.stopPropagation();
                                navigate(`/album/${song.albumId}`);
                              }
                            }}
                            className={song.albumId ? "hover:text-ink hover:underline" : ""}
                          >
                            {cleanTitle(song.album)}
                          </span>
                        ) : (
                          song.artist
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs text-ink-subtle tabular-nums hidden sm:inline">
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
          </section>
        )}

        {/* Top Albums Section */}
        {topAlbums.length > 0 && (
          <section className="space-y-4 content-auto">
            <h2 className="text-xl md:text-2xl font-display font-bold text-ink">
              Albums
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {topAlbums.map((album) => {
                const img = extractImageUrl(album);
                const openAlbum = () =>
                  navigate(`/album/${album.id}`, { state: { album } });
                return (
                  <div
                    key={album.id}
                    {...getInteractiveProps(openAlbum, `Open album ${cleanTitle(album.name || album.title)}`)}
                    onClick={openAlbum}
                    className="group rb-card rounded-2xl p-3 cursor-pointer hover:-translate-y-0.5 shadow-sm hover:shadow-md"
                  >
                    <div className="aspect-square rounded-xl overflow-hidden bg-tint mb-3">
                      <SafeImage
                        src={img}
                        alt={album.name || album.title}
                        iconSize={28}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    </div>
                    <h3 className="text-sm font-semibold text-ink truncate group-hover:text-primary transition-colors">
                      {cleanTitle(album.name || album.title)}
                    </h3>
                    <p className="text-xs text-ink-muted truncate mt-0.5">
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
          <section className="space-y-4 content-auto">
            <h2 className="text-xl md:text-2xl font-display font-bold text-ink">
              Singles & EPs
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {singles.map((single) => {
                const img = extractImageUrl(single);
                const openSingle = () =>
                  navigate(`/album/${single.id}`, { state: { album: single } });
                return (
                  <div
                    key={single.id}
                    {...getInteractiveProps(openSingle, `Open single ${cleanTitle(single.name || single.title)}`)}
                    onClick={openSingle}
                    className="group rb-card rounded-2xl p-3 cursor-pointer hover:-translate-y-0.5 shadow-sm hover:shadow-md"
                  >
                    <div className="aspect-square rounded-xl overflow-hidden bg-tint mb-3">
                      <SafeImage
                        src={img}
                        alt={single.name || single.title}
                        iconSize={28}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    </div>
                    <h3 className="text-sm font-semibold text-ink truncate group-hover:text-primary transition-colors">
                      {cleanTitle(single.name || single.title)}
                    </h3>
                    <p className="text-xs text-ink-muted truncate mt-0.5">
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
          <section className="rb-card rounded-2xl p-5 md:p-6 space-y-2">
            <h2 className="text-lg font-bold text-ink">About</h2>
            <div className="text-xs md:text-sm text-ink-muted leading-relaxed space-y-2">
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
