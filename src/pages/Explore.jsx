import React, { useState, useEffect, useCallback, useContext, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../services/apiClient";
import { PlayerContext } from "../context/PlayerContext";
import { normalizeSong } from "../utils/songUtils";
import { getInteractiveProps } from "../utils/a11y";
import SongContextMenu from "../components/SongContextMenu";
import SafeImage from "../components/SafeImage";
import { FaSearch, FaSpinner, FaPlay } from "react-icons/fa";
import { MdMoreVert, MdMusicNote } from "react-icons/md";

// --- Helper Components for Displaying Search Results ---

// Generic card for Albums, Artists, Playlists
const ResultCard = React.memo(({ item, type, onCardClick, onQuickPlay }) => {
  const imageUrl = item.image && item.image.length > 0
    ? item.image[item.image.length - 1].url
    : "";

  const isArtist = type === "artist";
  const label = item.title || item.name || "Result";

  return (
    <div
      {...getInteractiveProps(() => onCardClick(item, type), `Open ${type} ${label}`)}
      className="relative group rb-card rounded-2xl overflow-hidden p-3 cursor-pointer w-full max-w-[190px] hover:-translate-y-1 flex flex-col items-center text-center shadow-sm hover:shadow-xl"
      onClick={() => onCardClick(item, type)}
    >
      <div className="relative w-full aspect-square mb-3">
        <div className={`w-full h-full overflow-hidden ${isArtist ? "rounded-full" : "rounded-xl"} bg-tint`}>
          <SafeImage
            src={imageUrl}
            alt={label}
            iconSize={28}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onQuickPlay(item, type);
          }}
          aria-label={`Play ${item.title || item.name}`}
          className={`rb-play-fab rb-pressable absolute ${isArtist ? "bottom-1 right-1" : "bottom-2 right-2"} z-10 w-10 h-10 flex items-center justify-center bg-primary rounded-full text-on-primary shadow-lg cursor-pointer`}
        >
          <FaPlay className="h-3.5 w-3.5 ml-0.5" />
        </button>
      </div>
      <h3 className="font-display font-bold text-sm text-ink truncate w-full px-1 group-hover:text-primary transition-colors">
        {item.title || item.name}
      </h3>
      <p className="text-xs text-ink-muted truncate w-full px-1 capitalize mt-0.5">
        {item.description || item.artist || item.primaryArtists || type}
      </p>
    </div>
  );
});

// Card specifically for Songs from search results, integrates with PlayerContext & SongContextMenu
const SongResultCard = React.memo(({ songData, onCardClick, onOpenMenu }) => {
  const { cleanTitle } = useContext(PlayerContext);
  const norm = normalizeSong(songData);

  const imageUrl = norm?.image || "";

  return (
    <div
      {...getInteractiveProps(() => onCardClick(songData, "song"), `Play ${cleanTitle(norm?.title)}`)}
      onClick={() => onCardClick(songData, "song")}
      className="relative w-full group rb-card rb-card-lift rounded-2xl overflow-hidden p-3 cursor-pointer max-w-[190px] shadow-sm"
    >
      {/* Album Art */}
      <div className="relative w-full aspect-square rounded-xl overflow-hidden bg-tint">
        <SafeImage
          src={imageUrl}
          alt={norm?.title || "Song"}
          iconSize={28}
          className="object-cover w-full h-full rb-artwork-zoom"
          loading="lazy"
        />

        {/* Three-dot options trigger */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenMenu(norm, e.currentTarget.getBoundingClientRect());
          }}
          aria-label={`Options for ${norm?.title}`}
          className="absolute top-2 right-2 z-10 p-1.5 rounded-full bg-black/65 text-white opacity-0 group-hover:opacity-100 hover:bg-black/90 transition-opacity cursor-pointer"
        >
          <MdMoreVert size={17} />
        </button>

        {/* Floating Corner Play CTA */}
        <div className="rb-play-fab absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-primary text-on-primary shadow-xl flex items-center justify-center">
          <FaPlay className="h-3.5 w-3.5 ml-0.5" />
        </div>
      </div>

      {/* Title & Artist */}
      <div className="mt-3 text-ink text-left">
        <h3 className="font-display font-bold text-sm truncate group-hover:text-primary transition-colors">{cleanTitle(norm?.title)}</h3>
        <p className="text-xs text-ink-muted truncate mt-0.5">{norm?.artist || "Unknown Artist"}</p>
      </div>
    </div>
  );
});

// --- Main Explore Page Component ---

const Explore = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const [searchQuery, setSearchQuery] = useState(initialQuery);

  useEffect(() => {
    const paramQuery = searchParams.get("q");
    if (paramQuery !== null) {
      setSearchQuery(paramQuery);
    }
  }, [searchParams]);
  const [activeFilter, setActiveFilter] = useState("All"); // All, Songs, Albums, Artists, Playlists
  const [searchResults, setSearchResults] = useState({
    albums: [],
    songs: [],
    artists: [],
    playlists: [],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [menuState, setMenuState] = useState({ open: false, song: null, rect: null });

  const { playSong, setQueue, searchHistory, addToSearchHistory, removeFromSearchHistory } = useContext(PlayerContext);
  const abortControllerRef = useRef(null);

  // Debounced search function with AbortController cancellation
  const fetchSearchResults = useCallback(async (query, signal) => {
    if (!query.trim()) {
      setSearchResults({ albums: [], songs: [], artists: [], playlists: [] });
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const results = await api.searchAll(query, signal);
      setSearchResults(results);
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.error("Search failed:", err);
      setError("Failed to fetch search results. Please try again.");
      setSearchResults({ albums: [], songs: [], artists: [], playlists: [] });
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  // Effect for debouncing the search query with AbortController
  useEffect(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const handler = setTimeout(() => {
      fetchSearchResults(searchQuery, controller.signal);
    }, 350);

    return () => {
      clearTimeout(handler);
      controller.abort();
    };
  }, [searchQuery, fetchSearchResults]);

  const handleSearchSubmit = () => {
    if (searchQuery.trim()) {
      addToSearchHistory(searchQuery.trim());
    }
  };

  const handleHistoryClick = (query) => {
    setSearchQuery(query);
  };

  // Quick Play handler for hover Play overlay (or song click)
  const handleQuickPlay = useCallback(async (item, type) => {
    setLoading(true);
    try {
      let songsToPlay = [];
      let songToStart = null;

      if (type === 'song') {
        songToStart = normalizeSong(item);
        songsToPlay = songToStart ? [songToStart] : [];
      } else if (type === 'album') {
        const albumData = await api.getAlbum(item.url || item.id);
        const albumSongs = albumData?.songs || [];
        songsToPlay = albumSongs.map(normalizeSong).filter((s) => s && s.url);
        songToStart = songsToPlay.length > 0 ? songsToPlay[0] : null;
      } else if (type === 'playlist') {
        const playlistData = await api.getPlaylist(item.url || item.id, 50);
        const playlistSongs = playlistData?.songs || [];
        songsToPlay = playlistSongs.map(normalizeSong).filter((s) => s && s.url);
        songToStart = songsToPlay.length > 0 ? songsToPlay[0] : null;
      } else if (type === 'artist') {
        const artistData = await api.getArtist(item.url || item.id);
        const artistSongs = artistData?.topSongs || artistData?.songs || [];
        songsToPlay = artistSongs.map(normalizeSong).filter((s) => s && s.url);
        songToStart = songsToPlay.length > 0 ? songsToPlay[0] : null;
      }

      if (songToStart && songsToPlay.length > 0) {
        setQueue(songsToPlay);
        playSong(songToStart);
        if (searchQuery.trim()) {
          addToSearchHistory(searchQuery.trim());
        }
      } else {
        setError("No playable content found for this selection.");
      }
    } catch (err) {
      console.error("Error playing content from search:", err);
      setError("Failed to load content for playback. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [playSong, setQueue, addToSearchHistory, searchQuery]);

  // Function to handle card body click (navigates for album/artist/playlist, plays for song)
  const handleCardClick = useCallback((item, type) => {
    if (searchQuery.trim()) {
      addToSearchHistory(searchQuery.trim());
    }
    if (type === "artist" && item.id) {
      navigate(`/artist/${item.id}`, { state: { artist: item } });
      return;
    }
    if (type === "album" && item.id) {
      navigate(`/album/${item.id}`, { state: { album: item } });
      return;
    }
    if (type === "playlist" && item.id) {
      navigate(`/playlist/${item.id}`);
      return;
    }
    handleQuickPlay(item, type);
  }, [navigate, handleQuickPlay, addToSearchHistory, searchQuery]);

  const handleOpenMenu = useCallback((song, rect) => {
    setMenuState({ open: true, song, rect });
  }, []);

  // Helper to render a section of results
  const renderResultsSection = (title, items, CardComponent, type) => {
    if (!items || items.length === 0) return null;
    if (activeFilter !== "All" && activeFilter !== title) return null;

    return (
      <section className="mb-8 content-auto">
        <h2 className="text-ink text-xl sm:text-2xl font-display font-bold mb-4">{title}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {items.map((item) => (
            <CardComponent
              key={item.id || item.title || item.name}
              item={item}
              type={type}
              songData={item}
              onCardClick={handleCardClick}
              onQuickPlay={handleQuickPlay}
              onOpenMenu={handleOpenMenu}
            />
          ))}
        </div>
      </section>
    );
  };

  const genres = [
    { name: "Pop", gradient: "linear-gradient(135deg, #EC4899 0%, #BE185D 100%)" },
    { name: "Rock", gradient: "linear-gradient(135deg, #EF4444 0%, #991B1B 100%)" },
    { name: "Hip Hop", gradient: "linear-gradient(135deg, #F59E0B 0%, #B45309 100%)" },
    { name: "Electronic", gradient: "linear-gradient(135deg, #06B6D4 0%, #0E7490 100%)" },
    { name: "Indie", gradient: "linear-gradient(135deg, #10B981 0%, #047857 100%)" },
    { name: "R&B", gradient: "linear-gradient(135deg, #3B82F6 0%, #1D4ED8 100%)" },
    { name: "Classical", gradient: "linear-gradient(135deg, #D97706 0%, #78350F 100%)" },
    { name: "Jazz", gradient: "linear-gradient(135deg, #8B5CF6 0%, #5B21B6 100%)" },
  ];

  return (
    <div className="p-4 md:p-8 bg-background min-h-full text-ink pb-44 md:pb-28 max-w-[1600px] mx-auto w-full">
      {/* Search Bar */}
      <div className="py-2 mb-6">
        <div className="relative max-w-2xl mx-auto">
          <input
            type="text"
            placeholder="Search for songs, albums, artists, or playlists..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearchSubmit()}
            autoFocus
            className="w-full p-3 pl-10 rounded-full rb-card text-ink placeholder-ink-subtle focus:outline-none focus:ring-2 focus:ring-primary transition-[border-color,background-color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease-out)]"
          />
          <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
        </div>

        {/* Filters */}
        {searchQuery.trim() && (
          <div className="flex justify-center gap-2 mt-3 overflow-x-auto pb-1 no-scrollbar">
            {["All", "Songs", "Albums", "Artists", "Playlists"].map((filter) => (
              <button
                key={filter}
                onClick={() => setActiveFilter(filter)}
                className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap border cursor-pointer ${
                  activeFilter === filter
                    ? "bg-ink text-background border-ink"
                    : "rb-card text-ink-muted hover:text-ink hover:bg-tint-hover"
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Loading and Error States */}
      {loading && (
        <div className="flex justify-center items-center h-40">
          <FaSpinner className="animate-spin text-primary text-3xl" />
          <p className="ml-3 text-base text-ink-muted">Searching...</p>
        </div>
      )}
      {error && (
        <div className="text-red-500 text-center text-sm mt-4">{error}</div>
      )}

      {/* Search History & Genres (When no query) */}
      {!searchQuery.trim() && !loading && (
        <div className="max-w-5xl mx-auto">
          {/* Search History */}
          {searchHistory.length > 0 && (
            <section className="mb-10">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-ink text-xl font-bold">Recent Searches</h2>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {searchHistory.map((query, index) => (
                  <div
                    key={index}
                    className="group flex items-center gap-2 rb-card hover:bg-tint-hover px-4 py-2 rounded-full cursor-pointer transition-colors"
                    onClick={() => handleHistoryClick(query)}
                  >
                    <span className="text-sm text-ink">{query}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFromSearchHistory(query);
                      }}
                      className="text-ink-subtle hover:text-ink opacity-70 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Browse All / Genres */}
          <section>
            <h2 className="text-ink text-xl sm:text-2xl font-display font-bold mb-5">Browse All</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 sm:gap-4">
              {genres.map((genre) => (
                <button
                  type="button"
                  key={genre.name}
                  style={{ background: genre.gradient }}
                  className="h-28 sm:h-32 rounded-2xl p-4 relative overflow-hidden cursor-pointer hover:scale-[1.02] transition-transform shadow-sm border border-white/15 text-left flex flex-col justify-between group"
                  onClick={() => setSearchQuery(genre.name)}
                >
                  <h3 className="text-white text-lg sm:text-xl font-bold drop-shadow-sm relative z-10">
                    {genre.name}
                  </h3>
                  <MdMusicNote
                    size={64}
                    aria-hidden="true"
                    className="absolute -bottom-2 -right-2 text-white/15 rotate-12 group-hover:scale-110 transition-transform duration-300 pointer-events-none"
                  />
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* No Results */}
      {!loading && !error && searchQuery.trim() &&
        Object.values(searchResults).every(arr => arr.length === 0) && (
          <div className="text-center text-ink-muted mt-12">
            <p className="text-lg font-semibold text-ink">No results found for &ldquo;{searchQuery}&rdquo;</p>
            <p className="text-sm mt-2">Check your spelling or try different keywords.</p>
          </div>
        )}

      {/* Search Results Display */}
      {!loading && !error && searchQuery.trim() && (
        <div className="mt-4 space-y-8">
          {renderResultsSection("Songs", searchResults.songs, SongResultCard, "song")}
          {renderResultsSection("Playlists", searchResults.playlists, ResultCard, "playlist")}
          {renderResultsSection("Albums", searchResults.albums, ResultCard, "album")}
          {renderResultsSection("Artists", searchResults.artists, ResultCard, "artist")}
        </div>
      )}

      <SongContextMenu
        songData={menuState.song}
        isOpen={menuState.open}
        anchorRect={menuState.rect}
        onClose={() => setMenuState({ open: false, song: null, rect: null })}
      />
    </div>
  );
};

export default Explore;
