import React, { useMemo, useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { m } from "framer-motion";
import CardGrid from "../components/Cardgrid";
import Card from "../components/Card";
import CardSkeleton from "../components/CardSkeleton";
import PlaylistCard from "../components/PlaylistCard";
import LivingEqualizer from "../components/LivingEqualizer";
import { PlaylistsContent } from "./Playlists";
import { usePlayerState, usePlayerDispatch } from "../context/PlayerContext";
import { buildForYouRecommendations, MOOD_FILTERS } from "../services/mixEngine";
import { extractArtworkColors } from "../utils/artworkColors";
import { settingsManager } from "../services/settingsManager";
import { normalizeSong } from "../utils/songUtils";
import { MdPlayArrow, MdAutoAwesome, MdChevronLeft, MdChevronRight, MdMusicNote } from "react-icons/md";
import { FaPlay } from "react-icons/fa6";

const SpeedDialTile = ({ song, title, isActive, isPlaying, onPlay }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(song.image) && !imgFailed;

  return (
    <button
      type="button"
      onClick={() => onPlay(song)}
      className={`relative aspect-square rounded-2xl overflow-hidden text-left group bg-surface border cursor-pointer ${
        isActive ? "border-primary ring-1 ring-primary/50" : "border-line"
      }`}
    >
      {showImage ? (
        <img
          src={song.image}
          alt={title}
          width="140"
          height="140"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full bg-tint flex items-center justify-center text-ink-subtle">
          <MdMusicNote size={28} />
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />

      {isActive ? (
        <span className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/75 text-primary">
          <LivingEqualizer isPlaying={isPlaying} className="h-2.5 w-2.5" />
        </span>
      ) : (
        <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/55 text-white flex items-center justify-center opacity-85">
          <FaPlay size={9} className="ml-0.5" />
        </span>
      )}

      <span className="absolute bottom-1.5 left-2 right-2 text-[11px] font-semibold text-white line-clamp-1">
        {title}
      </span>
    </button>
  );
};

const Home = () => {
  const navigate = useNavigate();
  const {
    songs,
    homePlaylists,
    favorites,
    history,
    playlists,
    currentSong,
    isPlaying,
    loading,
    error,
  } = usePlayerState();

  const { playSong, setQueue, cleanTitle } = usePlayerDispatch();
  const [activeMood, setActiveMood] = useState("all");
  const [surfaceStyle, setSurfaceStyle] = useState(
    () => settingsManager.getSettings().surfaceStyle
  );
  const [auraGlow, setAuraGlow] = useState("rgba(34, 197, 94, 0.14)");
  const mixesRailRef = useRef(null);

  useEffect(() => {
    return settingsManager.subscribe((s) => setSurfaceStyle(s.surfaceStyle));
  }, []);

  useEffect(() => {
    if (surfaceStyle !== "liquid" || !currentSong?.image) return;
    let cancelled = false;
    extractArtworkColors(currentSong.image, currentSong.title || "").then((p) => {
      if (!cancelled && p?.glow) setAuraGlow(p.glow);
    });
    return () => {
      cancelled = true;
    };
  }, [surfaceStyle, currentSong?.image, currentSong?.title]);

  const { quickPicks, mixes, topArtist } = useMemo(() => {
    return buildForYouRecommendations({
      favorites,
      history,
      playlists,
      trendingSongs: songs,
      homePlaylists,
      activeMood,
    });
  }, [favorites, history, playlists, songs, homePlaylists, activeMood]);

  // Mobile YouTube Music Speed Dial (9 square cover tiles from recent/favorites/trending)
  const speedDial = useMemo(() => {
    const seen = new Set();
    const collected = [];
    const sources = [...(history || []), ...(favorites || []), ...(songs || [])];
    for (const raw of sources) {
      const normalized = normalizeSong(raw);
      if (!normalized?.id || !normalized?.url) continue;
      const key = String(normalized.id);
      if (seen.has(key)) continue;
      seen.add(key);
      collected.push(normalized);
      if (collected.length >= 9) break;
    }
    return collected;
  }, [history, favorites, songs]);

  const handlePlayQuickPicks = () => {
    if (quickPicks.length === 0) return;
    setQueue(quickPicks);
    playSong(quickPicks[0], {}, 0);
  };

  const handleOpenMix = (mix) => {
    navigate(`/playlist/${mix.id}`, { state: { playlist: mix } });
  };

  const handlePlayMix = (mix) => {
    if (mix.songs?.length > 0) {
      setQueue(mix.songs);
      playSong(mix.songs[0], {}, 0);
    } else {
      handleOpenMix(mix);
    }
  };

  const scrollMixes = (direction) => {
    const el = mixesRailRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 360, behavior: "smooth" });
  };

  return (
    <div className="flex flex-col h-full flex-1 overflow-y-auto overflow-x-hidden bg-background pb-44 md:pb-28 relative">
      {/* Subtle Ambient Aura Wash in Liquid Glass Mode */}
      {surfaceStyle === "liquid" && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-72 opacity-60 transition-opacity duration-500"
          style={{
            background: `radial-gradient(ellipse 80% 90% at 25% 0%, ${auraGlow}, transparent 72%)`,
          }}
        />
      )}

      <div className="relative z-10 flex flex-col gap-7 sm:gap-8 p-4 sm:p-6 md:p-8 max-w-[1600px] w-full mx-auto">
        {error && (
          <div className="text-red-500 bg-red-500/10 p-4 rounded-2xl border border-red-500/20 text-center text-sm">
            {error}
          </div>
        )}

        {/* 1. Mood & Vibe Filter Bar (Desktop & Mobile YT Music Chips) */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
          {MOOD_FILTERS.map((mood) => {
            const isSelected = activeMood === mood.id;
            return (
              <button
                key={mood.id}
                type="button"
                onClick={() => setActiveMood(mood.id)}
                className={`relative px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer border ${
                  isSelected
                    ? "text-background border-transparent"
                    : "rb-card text-ink-muted hover:text-ink hover:bg-tint-hover"
                }`}
              >
                {isSelected && (
                  <m.span
                    layoutId="homeMoodPill"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    className="absolute inset-0 bg-ink rounded-full"
                  />
                )}
                <span className="relative z-10">{mood.label}</span>
              </button>
            );
          })}
        </div>

        {/* 1. Quick Picks (First on both Mobile & Desktop; 4-row swipe shelf on mobile, 2/3-col grid on desktop) */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-primary font-bold flex items-center gap-1">
                <MdAutoAwesome size={13} />
                Start Radio From A Song
              </p>
              <h2 className="text-xl sm:text-2xl md:text-3xl font-display font-bold text-ink tracking-tight">
                Quick Picks
              </h2>
            </div>

            {quickPicks.length > 0 && (
              <button
                type="button"
                onClick={handlePlayQuickPicks}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-tint hover:bg-tint-hover text-xs font-semibold text-ink border border-line transition-colors cursor-pointer"
              >
                <MdPlayArrow size={17} />
                Play All
              </button>
            )}
          </div>

          {loading && quickPicks.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {[...Array(6)].map((_, i) => (
                <CardSkeleton key={i} compact={true} />
              ))}
            </div>
          ) : (
            <>
              {/* Mobile: YouTube Music 4-row horizontal column shelf */}
              <div className="sm:hidden grid grid-flow-col grid-rows-4 auto-cols-[84vw] gap-2 overflow-x-auto snap-x snap-mandatory no-scrollbar pt-1 pb-2 -mx-4 px-4 scroll-px-4">
                {quickPicks.map((song) => (
                  <div key={`qp-mob-${song.id}`} className="snap-start">
                    <Card
                      songData={song}
                      compact={true}
                      playSong={(s) => {
                        setQueue(quickPicks);
                        playSong(s);
                      }}
                      cleanTitle={cleanTitle}
                    />
                  </div>
                ))}
              </div>

              {/* Tablet & Desktop: Clean 2- or 3-column grid */}
              <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {quickPicks.slice(0, 9).map((song) => (
                  <Card
                    key={`qp-desk-${song.id}`}
                    songData={song}
                    compact={true}
                    playSong={(s) => {
                      setQueue(quickPicks);
                      playSong(s);
                    }}
                    cleanTitle={cleanTitle}
                  />
                ))}
              </div>
            </>
          )}
        </section>

        {/* 2. Mobile-Only YouTube Music Speed Dial (Second section on mobile) */}
        <section className="sm:hidden space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                Jump Back In
              </p>
              <h2 className="text-xl font-display font-bold text-ink tracking-tight">
                Speed Dial
              </h2>
            </div>
            {speedDial.length > 0 && (
              <button
                type="button"
                onClick={() => navigate("/history")}
                className="text-xs font-semibold text-primary px-2.5 py-1 rounded-full bg-primary/10 cursor-pointer"
              >
                History
              </button>
            )}
          </div>

          {loading && speedDial.length === 0 ? (
            <div className="grid grid-cols-3 gap-2.5">
              {[...Array(6)].map((_, i) => (
                <div
                  key={i}
                  className="aspect-square rounded-2xl bg-tint border border-line animate-pulse"
                />
              ))}
            </div>
          ) : speedDial.length === 0 ? (
            <div className="rb-card rounded-2xl p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center flex-shrink-0">
                  <MdMusicNote size={20} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink truncate">
                    No recent tracks yet
                  </p>
                  <p className="text-[11px] text-ink-muted truncate">
                    Play songs to fill your Speed Dial
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate("/explore")}
                className="px-3.5 py-1.5 rounded-full bg-primary text-on-primary text-xs font-bold flex-shrink-0 cursor-pointer"
              >
                Explore
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2.5">
              {speedDial.map((song) => {
                const title = cleanTitle(song.title);
                const isActive =
                  currentSong?.id && String(currentSong.id) === String(song.id);
                return (
                  <SpeedDialTile
                    key={`sd-${song.id}`}
                    song={song}
                    title={title}
                    isActive={isActive}
                    isPlaying={isPlaying}
                    onPlay={(s) => playSong(s)}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* 4. Made For You — Personalized Algorithmic Mixes */}
        {(mixes.length > 0 || loading) && (
          <section className="space-y-4 content-auto">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-xl sm:text-2xl md:text-3xl font-display font-bold text-ink tracking-tight">
                  Made For You
                </h2>
                <p className="text-xs md:text-sm text-ink-muted mt-0.5">
                  {topArtist
                    ? `Personalized mixes inspired by ${topArtist} and your listening history`
                    : "Curated algorithmic mixes tailored to your vibe"}
                </p>
              </div>

              {mixes.length > 3 && (
                <div className="hidden md:flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => scrollMixes(-1)}
                    aria-label="Scroll mixes left"
                    className="p-1.5 rounded-full bg-tint hover:bg-tint-hover border border-line text-ink cursor-pointer transition-colors"
                  >
                    <MdChevronLeft size={20} />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollMixes(1)}
                    aria-label="Scroll mixes right"
                    className="p-1.5 rounded-full bg-tint hover:bg-tint-hover border border-line text-ink cursor-pointer transition-colors"
                  >
                    <MdChevronRight size={20} />
                  </button>
                </div>
              )}
            </div>

            {loading && mixes.length === 0 ? (
              <div className="flex overflow-x-hidden gap-3.5 pb-2">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="flex-shrink-0 w-40 sm:w-44">
                    <CardSkeleton compact={false} />
                  </div>
                ))}
              </div>
            ) : (
              <div
                ref={mixesRailRef}
                className="flex overflow-x-auto snap-x snap-mandatory gap-3.5 sm:gap-4 no-scrollbar pt-1 pb-3 -mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:scroll-px-0"
              >
                {mixes.map((mix) => (
                  <div key={mix.id} className="flex-shrink-0 w-40 sm:w-48 snap-start">
                    <PlaylistCard
                      playlist={mix}
                      cleanTitle={cleanTitle}
                      onClick={handleOpenMix}
                      onPlay={handlePlayMix}
                      badge="For You"
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 5. Trending Now */}
        {!error && (
          <section>
            <CardGrid
              Data={songs}
              title="Trending Now"
              loading={loading}
              playSong={playSong}
              cleanTitle={cleanTitle}
            />
          </section>
        )}

        {/* 6. Featured Playlists */}
        <section className="mb-8 content-auto">
          <PlaylistsContent
            compact={true}
            title="Featured Playlists"
            homePlaylists={homePlaylists}
            loading={loading}
            cleanTitle={cleanTitle}
          />
        </section>
      </div>
    </div>
  );
};

export default Home;
