import React, { useState, useEffect, useRef, useMemo } from "react";
import { AnimatePresence, m } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { FiSearch, FiX, FiArrowRight, FiDisc, FiUser, FiMusic } from "react-icons/fi";
import { FaPlay } from "react-icons/fa6";
import { usePlayerState, usePlayerDispatch } from "../context/PlayerContext";
import api from "../services/apiClient";
import { normalizeSong, extractImageUrl } from "../utils/songUtils";
import SafeImage from "./SafeImage";

const QUICK_ROUTES = [
  { label: "Home", path: "/" },
  { label: "Explore", path: "/explore" },
  { label: "Playlists", path: "/playlists" },
  { label: "Liked Songs", path: "/favorites" },
  { label: "Offline Downloads", path: "/downloads" },
  { label: "Appearance & EQ", path: "/settings" },
];

const CommandPalette = () => {
  const navigate = useNavigate();
  const { isCommandOpen, playlists, favorites } = usePlayerState();
  const { setIsCommandOpen, playSong, cleanTitle, addToSearchHistory } =
    usePlayerDispatch();

  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [results, setResults] = useState({
    songs: [],
    albums: [],
    artists: [],
  });
  const inputRef = useRef(null);
  const abortRef = useRef(null);
  const itemRefs = useRef([]);

  useEffect(() => {
    if (isCommandOpen) {
      setTimeout(() => inputRef.current?.focus(), 30);
    } else {
      setQuery("");
      setActiveIndex(0);
      setResults({ songs: [], albums: [], artists: [] });
    }
  }, [isCommandOpen]);

  useEffect(() => {
    if (!isCommandOpen) return;
    if (abortRef.current) abortRef.current.abort();

    const trimmed = query.trim();
    if (!trimmed) {
      setResults({ songs: [], albums: [], artists: [] });
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);

    const timer = setTimeout(async () => {
      try {
        const res = await api.searchAll(trimmed, controller.signal);
        if (!controller.signal.aborted && res) {
          setResults({
            songs: (res.songs || []).slice(0, 5),
            artists: (res.artists || []).slice(0, 3),
            albums: (res.albums || []).slice(0, 3),
          });
        }
      } catch (err) {
        if (err.name !== "AbortError") {
          setResults({ songs: [], albums: [], artists: [] });
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 260);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isCommandOpen]);

  const localPlaylistMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return (playlists || []).slice(0, 3);
    return (playlists || [])
      .filter((pl) => pl.name?.toLowerCase().includes(q))
      .slice(0, 3);
  }, [playlists, query]);

  const localFavoriteMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return (favorites || []).slice(0, 3);
    return (favorites || [])
      .filter(
        (f) =>
          f.title?.toLowerCase().includes(q) || f.artist?.toLowerCase().includes(q)
      )
      .slice(0, 3);
  }, [favorites, query]);

  const normalizedResultSongs = useMemo(
    () => results.songs.map(normalizeSong).filter(Boolean),
    [results.songs]
  );

  const actionableItems = useMemo(() => {
    const items = [];
    if (!query.trim()) {
      QUICK_ROUTES.forEach((r) => {
        items.push({ key: `route-${r.path}`, run: () => closeAndNavigate(r.path) });
      });
      localFavoriteMatches.forEach((song) => {
        items.push({ key: `fav-${song.id}`, run: () => handlePlaySong(song) });
      });
    } else if (!loading) {
      normalizedResultSongs.forEach((song) => {
        items.push({ key: `song-${song.id}`, run: () => handlePlaySong(song) });
      });
      results.artists.forEach((artist) => {
        items.push({
          key: `art-${artist.id}`,
          run: () => closeAndNavigate(`/artist/${artist.id}`, { artist }),
        });
      });
      results.albums.forEach((album) => {
        items.push({
          key: `alb-${album.id}`,
          run: () => closeAndNavigate(`/album/${album.id}`, { album }),
        });
      });
      localPlaylistMatches.forEach((pl) => {
        items.push({ key: `pl-${pl.id}`, run: () => closeAndNavigate(`/playlist/${pl.id}`) });
      });
    }
    return items;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, loading, localFavoriteMatches, normalizedResultSongs, results.artists, results.albums, localPlaylistMatches]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, loading, results]);

  useEffect(() => {
    itemRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const closeAndNavigate = (path, state) => {
    setIsCommandOpen(false);
    navigate(path, state ? { state } : undefined);
  };

  const handlePlaySong = (raw) => {
    const song = normalizeSong(raw);
    if (!song?.url) return;
    if (query.trim()) addToSearchHistory(query.trim());
    playSong(song);
    setIsCommandOpen(false);
  };

  return (
    <AnimatePresence>
      {isCommandOpen && (
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={() => setIsCommandOpen(false)}
          className="fixed inset-0 z-[80] bg-black/60 rb-modal-backdrop flex items-start justify-center pt-[10vh] px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Quick Search & Navigation"
        >
          <m.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -10 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-3xl rb-dock rb-pointer-glass overflow-hidden text-ink"
          >
            <div className="flex items-center gap-3 px-5 py-4 border-b border-line">
              <FiSearch size={19} className="text-primary flex-shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown" && actionableItems.length > 0) {
                    e.preventDefault();
                    setActiveIndex((prev) => (prev + 1) % actionableItems.length);
                  } else if (e.key === "ArrowUp" && actionableItems.length > 0) {
                    e.preventDefault();
                    setActiveIndex((prev) => (prev - 1 + actionableItems.length) % actionableItems.length);
                  } else if (e.key === "Enter") {
                    const targetItem = actionableItems[activeIndex] || actionableItems[0];
                    if (targetItem) {
                      e.preventDefault();
                      targetItem.run();
                    }
                  }
                }}
                placeholder="Search songs, artists, albums, or jump anywhere..."
                className="flex-1 bg-transparent text-sm sm:text-base text-ink placeholder-ink-subtle focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="p-1.5 rounded-full text-ink-muted hover:text-ink hover:bg-tint transition-colors cursor-pointer"
                >
                  <FiX size={16} />
                </button>
              )}
              <kbd className="hidden sm:inline-flex px-2 py-0.5 rounded-md bg-tint border border-line text-[10px] font-mono font-semibold text-ink-muted">
                ESC
              </kbd>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-3 sm:p-4 space-y-5">
              {!query.trim() ? (
                <>
                  <div className="space-y-2">
                    <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                      Jump To
                    </p>
                    <div className="flex flex-wrap gap-2 px-1">
                      {QUICK_ROUTES.map((r, routeIdx) => {
                        const isSelected = activeIndex === routeIdx;
                        return (
                          <button
                            key={r.path}
                            ref={(el) => {
                              itemRefs.current[routeIdx] = el;
                            }}
                            type="button"
                            aria-selected={isSelected}
                            onMouseEnter={() => setActiveIndex(routeIdx)}
                            onClick={() => closeAndNavigate(r.path)}
                            className={`rb-glass-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-semibold text-ink transition-colors cursor-pointer ${
                              isSelected
                                ? "bg-tint-hover border-primary/50 ring-1 ring-primary/40"
                                : "bg-tint hover:bg-tint-hover border-line"
                            }`}
                          >
                            <span>{r.label}</span>
                            <FiArrowRight size={12} className="text-ink-subtle" />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {localFavoriteMatches.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                        Quick Play Favorites
                      </p>
                      {localFavoriteMatches.map((song, favIdx) => {
                        const flatIdx = QUICK_ROUTES.length + favIdx;
                        const isSelected = activeIndex === flatIdx;
                        return (
                          <button
                            key={`cmd-fav-${song.id}`}
                            ref={(el) => {
                              itemRefs.current[flatIdx] = el;
                            }}
                            type="button"
                            aria-selected={isSelected}
                            onMouseEnter={() => setActiveIndex(flatIdx)}
                            onClick={() => handlePlaySong(song)}
                            className={`w-full flex items-center gap-3 p-2 rounded-2xl transition-colors text-left cursor-pointer group ${
                              isSelected ? "bg-tint-hover ring-1 ring-primary/40" : "hover:bg-tint"
                            }`}
                          >
                            <SafeImage
                              src={song.image}
                              alt={cleanTitle(song.title)}
                              width={40}
                              height={40}
                              className="w-10 h-10 rounded-xl object-cover bg-tint flex-shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold text-ink truncate group-hover:text-primary transition-colors">
                                {cleanTitle(song.title)}
                              </p>
                              <p className="text-xs text-ink-muted truncate">{song.artist}</p>
                            </div>
                            <FaPlay size={12} className={`text-primary mr-2 ${isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : loading ? (
                <div className="py-10 text-center text-sm text-ink-muted">
                  Searching catalog...
                </div>
              ) : (
                <div className="space-y-5">
                  {normalizedResultSongs.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-ink-subtle flex items-center gap-1.5">
                        <FiMusic size={12} className="text-primary" /> Tracks
                      </p>
                      {normalizedResultSongs.map((song, idx) => {
                        const isSelected = activeIndex === idx;
                        return (
                          <button
                            key={`cmd-song-${song.id}`}
                            ref={(el) => {
                              itemRefs.current[idx] = el;
                            }}
                            type="button"
                            aria-selected={isSelected}
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={() => handlePlaySong(song)}
                            className={`w-full flex items-center gap-3 p-2 rounded-2xl transition-colors text-left cursor-pointer group ${
                              isSelected ? "bg-tint-hover ring-1 ring-primary/40" : "hover:bg-tint"
                            }`}
                          >
                            <SafeImage
                              src={song.image}
                              alt={cleanTitle(song.title)}
                              width={40}
                              height={40}
                              className="w-10 h-10 rounded-xl object-cover bg-tint flex-shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold text-ink truncate group-hover:text-primary transition-colors">
                                {cleanTitle(song.title)}
                              </p>
                              <p className="text-xs text-ink-muted truncate">{song.artist}</p>
                            </div>
                            <span className={`w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center transition-opacity ${isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
                              <FaPlay size={11} className="ml-0.5" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {results.artists.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-ink-subtle flex items-center gap-1.5">
                        <FiUser size={12} /> Artists
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {results.artists.map((artist, artIdx) => {
                          const flatIdx = normalizedResultSongs.length + artIdx;
                          const isSelected = activeIndex === flatIdx;
                          return (
                            <button
                              key={`cmd-art-${artist.id}`}
                              ref={(el) => {
                                itemRefs.current[flatIdx] = el;
                              }}
                              type="button"
                              aria-selected={isSelected}
                              onMouseEnter={() => setActiveIndex(flatIdx)}
                              onClick={() =>
                                closeAndNavigate(`/artist/${artist.id}`, { artist })
                              }
                              className={`flex items-center gap-2.5 p-2 rounded-2xl border text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? "bg-tint-hover border-primary/50 ring-1 ring-primary/40"
                                  : "bg-tint/60 hover:bg-tint-hover border-line"
                              }`}
                            >
                              <SafeImage
                                src={extractImageUrl(artist)}
                                alt={artist.name || artist.title}
                                width={36}
                                height={36}
                                className="w-9 h-9 rounded-full object-cover flex-shrink-0 bg-tint"
                              />
                              <span className="text-xs font-semibold text-ink truncate">
                                {cleanTitle(artist.name || artist.title)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {results.albums.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-ink-subtle flex items-center gap-1.5">
                        <FiDisc size={12} /> Albums
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {results.albums.map((album, albIdx) => {
                          const flatIdx =
                            normalizedResultSongs.length + results.artists.length + albIdx;
                          const isSelected = activeIndex === flatIdx;
                          return (
                            <button
                              key={`cmd-alb-${album.id}`}
                              ref={(el) => {
                                itemRefs.current[flatIdx] = el;
                              }}
                              type="button"
                              aria-selected={isSelected}
                              onMouseEnter={() => setActiveIndex(flatIdx)}
                              onClick={() =>
                                closeAndNavigate(`/album/${album.id}`, { album })
                              }
                              className={`flex items-center gap-2.5 p-2 rounded-2xl border text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? "bg-tint-hover border-primary/50 ring-1 ring-primary/40"
                                  : "bg-tint/60 hover:bg-tint-hover border-line"
                              }`}
                            >
                              <SafeImage
                                src={extractImageUrl(album)}
                                alt={album.name || album.title}
                                width={36}
                                height={36}
                                className="w-9 h-9 rounded-lg object-cover flex-shrink-0 bg-tint"
                              />
                              <span className="text-xs font-semibold text-ink truncate">
                                {cleanTitle(album.name || album.title)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {localPlaylistMatches.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                        Your Playlists
                      </p>
                      <div className="flex flex-wrap gap-2 px-1">
                        {localPlaylistMatches.map((pl, plIdx) => {
                          const flatIdx =
                            normalizedResultSongs.length +
                            results.artists.length +
                            results.albums.length +
                            plIdx;
                          const isSelected = activeIndex === flatIdx;
                          return (
                            <button
                              key={`cmd-pl-${pl.id}`}
                              ref={(el) => {
                                itemRefs.current[flatIdx] = el;
                              }}
                              type="button"
                              aria-selected={isSelected}
                              onMouseEnter={() => setActiveIndex(flatIdx)}
                              onClick={() => closeAndNavigate(`/playlist/${pl.id}`)}
                              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold text-ink cursor-pointer ${
                                isSelected
                                  ? "bg-tint-hover border-primary/50 ring-1 ring-primary/40"
                                  : "bg-tint hover:bg-tint-hover border-line"
                              }`}
                            >
                              {pl.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {results.songs.length === 0 &&
                    results.artists.length === 0 &&
                    results.albums.length === 0 && (
                      <div className="py-8 text-center text-sm text-ink-muted">
                        No matches for &ldquo;{query}&rdquo;.{" "}
                        <button
                          type="button"
                          onClick={() => closeAndNavigate("/explore")}
                          className="text-primary font-semibold hover:underline cursor-pointer"
                        >
                          Open Explore
                        </button>
                      </div>
                    )}
                </div>
              )}
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
};

export default CommandPalette;
