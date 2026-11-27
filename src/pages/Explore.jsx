import React, { useState, useEffect, useCallback, useContext, useRef } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/apiClient";
import { PlayerContext } from "../context/PlayerContext";
import { normalizeSong } from "../utils/songUtils";
import SongContextMenu from "../components/SongContextMenu";
import { FaSearch, FaSpinner, FaPlay } from "react-icons/fa";
import { MdMoreVert } from "react-icons/md";

// --- Helper Components for Displaying Search Results ---

// Generic card for Albums, Artists, Playlists
const ResultCard = React.memo(({ item, type, onCardClick, onQuickPlay }) => {
  const imageUrl = item.image && item.image.length > 0
    ? item.image[item.image.length - 1].url
    : `https://placehold.co/170x170/333333/FFFFFF?text=${type.toUpperCase()}`;

  const isArtist = type === "artist";

  return (
    <div
      className="relative group bg-[#111] hover:bg-[#1c1c1c] transition duration-300 rounded-xl overflow-hidden p-3 cursor-pointer w-full max-w-[170px] hover:-translate-y-1 flex flex-col items-center text-center border border-white/5"
      onClick={() => onCardClick(item, type)}
    >
      <div className="relative w-full aspect-square mb-3">
        <div className={`w-full h-full overflow-hidden ${isArtist ? "rounded-full" : "rounded-lg"} bg-white/5`}>
          <img
            src={imageUrl}
            alt={item.title || item.name || "Result"}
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
          className={`absolute ${isArtist ? "bottom-1 right-1" : "bottom-2 right-2"} z-10 w-10 h-10 flex items-center justify-center bg-primary rounded-full text-black opacity-0 group-hover:opacity-100 translate-y-2 group-hover:translate-y-0 transition-all shadow-xl ring-2 ring-[#111] hover:scale-105 cursor-pointer`}
        >
          <FaPlay className="h-3.5 w-3.5 ml-0.5" />
        </button>
      </div>
      <h3 className="font-bold text-sm text-white truncate w-full px-1">
        {item.title || item.name}
      </h3>
      <p className="text-xs text-gray-400 truncate w-full px-1 capitalize mt-0.5">
        {item.description || item.artist || item.primaryArtists || type}
      </p>
    </div>
  );
});

// Card specifically for Songs from search results, integrates with PlayerContext & SongContextMenu
const SongResultCard = React.memo(({ songData, onCardClick, onOpenMenu }) => {
  const { cleanTitle } = useContext(PlayerContext);
  const norm = normalizeSong(songData);

  const imageUrl = norm?.image || `https://placehold.co/170x170/333333/FFFFFF?text=Song`;

  return (
    <div
      onClick={() => onCardClick(songData, "song")}
      className="relative w-full group bg-[#111] hover:bg-[#1c1c1c] transition duration-300 rounded-xl overflow-hidden p-3 cursor-pointer max-w-[170px] hover:-translate-y-1 border border-white/5"
    >
      {/* Album Art */}
      <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-white/5">
        <img
          src={imageUrl}
          alt={norm?.title || "Song"}
          className="object-cover w-full h-full"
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
          className="absolute top-2 right-2 z-10 p-1.5 rounded-full bg-black/65 text-white opacity-0 group-hover:opacity-100 hover:bg-black/90 transition-all cursor-pointer"
        >
          <MdMoreVert size={17} />
        </button>

        {/* Play Overlay */}
        <div
          className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition duration-300"
        >
          <div className="bg-primary p-3 rounded-full text-black shadow-lg">
            <FaPlay className="h-4 w-4 ml-0.5" />
          </div>
        </div>
      </div>

      {/* Title & Artist */}
      <div className="mt-3 text-white text-center">
        <h3 className="font-bold text-sm truncate">{cleanTitle(norm?.title)}</h3>
        <p className="text-xs text-gray-400 truncate mt-0.5">{norm?.artist || "Unknown Artist"}</p>
      </div>
    </div>
  );
});

// --- Main Explore Page Component ---

const Explore = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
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
      <section className="mb-8">
        <h2 className="text-white text-2xl font-bold mb-4">{title}</h2>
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
    { name: "Pop", color: "bg-pink-500" },
    { name: "Rock", color: "bg-red-500" },
    { name: "Hip Hop", color: "bg-orange-500" },
    { name: "Electronic", color: "bg-teal-500" },
    { name: "Indie", color: "bg-purple-500" },
    { name: "R&B", color: "bg-blue-500" },
    { name: "Classical", color: "bg-yellow-600" },
    { name: "Jazz", color: "bg-indigo-500" },
  ];

  return (
    <div className="p-4 md:p-8 bg-black min-h-screen text-white pb-24 md:pb-8 mb-20">
      {/* Search Bar */}
      <div className="sticky top-0 z-10 bg-black/80 backdrop-blur-md py-4 -mx-4 px-4 md:-mx-8 md:px-8 mb-2">
        <div className="relative max-w-2xl mx-auto">
          <input
            type="text"
            placeholder="Search for songs, albums, artists, or playlists..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearchSubmit()}
            className="w-full p-3 pl-10 rounded-full bg-[#1c1c1c] text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500 transition-all"
          />
          <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        </div>

        {/* Filters */}
        {searchQuery.trim() && (
          <div className="flex justify-center gap-2 mt-4 overflow-x-auto pb-2 no-scrollbar">
            {["All", "Songs", "Albums", "Artists", "Playlists"].map((filter) => (
              <button
                key={filter}
                onClick={() => setActiveFilter(filter)}
                className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${
                  activeFilter === filter
                    ? "bg-white text-black"
                    : "bg-[#1c1c1c] text-white hover:bg-[#2a2a2a]"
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
          <FaSpinner className="animate-spin text-green-500 text-4xl" />
          <p className="ml-3 text-lg">Searching...</p>
        </div>
      )}
      {error && (
        <div className="text-red-500 text-center text-lg mt-4">{error}</div>
      )}

      {/* Search History & Genres (When no query) */}
      {!searchQuery.trim() && !loading && (
        <div className="max-w-5xl mx-auto">
          {/* Search History */}
          {searchHistory.length > 0 && (
            <section className="mb-10">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-white text-xl font-bold">Recent Searches</h2>
              </div>
              <div className="flex flex-wrap gap-3">
                {searchHistory.map((query, index) => (
                  <div
                    key={index}
                    className="group flex items-center gap-2 bg-[#1c1c1c] hover:bg-[#2a2a2a] px-4 py-2 rounded-full cursor-pointer transition-colors"
                    onClick={() => handleHistoryClick(query)}
                  >
                    <span className="text-sm text-gray-200">{query}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFromSearchHistory(query);
                      }}
                      className="text-gray-500 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity"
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
            <h2 className="text-white text-2xl font-bold mb-6">Browse All</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {genres.map((genre) => (
                <div
                  key={genre.name}
                  className={`${genre.color} h-32 rounded-xl p-4 relative overflow-hidden cursor-pointer hover:scale-105 transition-transform`}
                  onClick={() => setSearchQuery(genre.name)}
                >
                  <h3 className="text-white text-xl font-bold">{genre.name}</h3>
                  {/* Decorative circle */}
                  <div className="absolute -bottom-4 -right-4 w-24 h-24 bg-white/20 rounded-full transform rotate-12" />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* No Results */}
      {!loading && !error && searchQuery.trim() &&
        Object.values(searchResults).every(arr => arr.length === 0) && (
          <div className="text-center text-gray-400 mt-12">
            <p className="text-xl">No results found for "{searchQuery}"</p>
            <p className="text-sm mt-2">Please make sure your words are spelled correctly or use less or different keywords.</p>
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
