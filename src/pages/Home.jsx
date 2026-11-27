import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import CardGrid from "../components/Cardgrid";
import Card from "../components/Card";
import CardSkeleton from "../components/CardSkeleton";
import PlaylistCard from "../components/PlaylistCard";
import { PlaylistsContent } from "./Playlists";
import { usePlayerState, usePlayerDispatch } from "../context/PlayerContext";
import { buildForYouRecommendations, MOOD_FILTERS } from "../services/mixEngine";
import { MdPlayArrow, MdAutoAwesome } from "react-icons/md";

const Home = () => {
  const navigate = useNavigate();
  const {
    songs,
    homePlaylists,
    favorites,
    history,
    playlists,
    loading,
    error,
  } = usePlayerState();

  const { playSong, setQueue, cleanTitle } = usePlayerDispatch();
  const [activeMood, setActiveMood] = useState("all");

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

  return (
    <div className="flex flex-col h-full flex-1 overflow-y-auto bg-background pb-36 md:pb-24">
      <div className="flex flex-col gap-8 p-4 sm:p-6 md:p-8 max-w-[1600px] w-full mx-auto">
        {error && (
          <div className="text-red-400 bg-red-500/10 p-4 rounded-xl border border-red-500/20 text-center">
            {error}
          </div>
        )}

        {/* 1. Mood & Vibe Filter Bar (YouTube Music Style) */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
          {MOOD_FILTERS.map((mood) => {
            const isSelected = activeMood === mood.id;
            return (
              <button
                key={mood.id}
                type="button"
                onClick={() => setActiveMood(mood.id)}
                className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-200 cursor-pointer border ${
                  isSelected
                    ? "bg-white text-black border-white shadow-md"
                    : "bg-surface/70 hover:bg-white/10 text-gray-300 border-white/10"
                }`}
              >
                {mood.label}
              </button>
            );
          })}
        </div>

        {/* 2. Quick Picks For You (YouTube Music Style) */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-primary font-bold flex items-center gap-1">
                <MdAutoAwesome size={13} />
                Start Radio From A Song
              </p>
              <h2 className="text-2xl md:text-3xl font-display font-bold text-white tracking-tight">
                Quick Picks
              </h2>
            </div>

            {quickPicks.length > 0 && (
              <button
                type="button"
                onClick={handlePlayQuickPicks}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white border border-white/10 transition-colors cursor-pointer"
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
              {/* Mobile: Swipeable 4-row column shelf (YouTube Music style) */}
              <div className="sm:hidden grid grid-flow-col grid-rows-4 auto-cols-[84vw] gap-2 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1">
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

        {/* 3. Made For You — Algorithmic Mixes (Spotify Daily Mix Style) */}
        {(mixes.length > 0 || loading) && (
          <section className="space-y-4">
            <div>
              <h2 className="text-2xl md:text-3xl font-display font-bold text-white tracking-tight">
                Made For You
              </h2>
              <p className="text-xs md:text-sm text-gray-400 mt-0.5">
                {topArtist
                  ? `Personalized mixes inspired by ${topArtist} and your listening history`
                  : "Curated algorithmic mixes tailored to your vibe"}
              </p>
            </div>

            {loading && mixes.length === 0 ? (
              <div className="flex overflow-x-hidden gap-3 pb-2">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="flex-shrink-0 w-36 sm:w-44">
                    <CardSkeleton compact={false} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex overflow-x-auto gap-3 sm:gap-4 no-scrollbar pb-2">
                {mixes.map((mix) => (
                  <div key={mix.id} className="flex-shrink-0 w-36 sm:w-44">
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

        {/* 4. Trending Now */}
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

        {/* 5. Featured Playlists */}
        <section className="mb-8">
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
