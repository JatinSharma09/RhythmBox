import React, {
  createContext,
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
  useContext,
} from "react";
import api from "../services/apiClient";
import audioEngine from "../services/audioEngine";
import { AudioPlaybackStateContext } from "./AudioPlaybackStateContext";
import { useToast } from "./ToastContext";
import { normalizeSong } from "../utils/songUtils";

export const PlayerContext = createContext(null);
export const PlayerStateContext = createContext(null);
export const PlayerDispatchContext = createContext(null);

export const usePlayer = () => {
  const context = useContext(PlayerContext);
  if (!context) {
    throw new Error("usePlayer must be used within a PlayerProvider");
  }
  return context;
};

export const usePlayerState = () => {
  const state = useContext(PlayerStateContext);
  const unified = useContext(PlayerContext);
  return state || unified;
};

export const usePlayerDispatch = () => {
  const dispatch = useContext(PlayerDispatchContext);
  const unified = useContext(PlayerContext);
  return dispatch || unified;
};

export const PlayerProvider = ({ children }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [volume, setVolumeState] = useState(() => {
    const saved = localStorage.getItem("rhythmbox_volume");
    return saved ? parseFloat(saved) : 1;
  });
  const [queue, setQueueState] = useState(() => {
    try {
      const saved = localStorage.getItem("rhythmbox_queue");
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return (parsed || [])
        .map(normalizeSong)
        .filter((s) => s && s.url && !s.url.includes("jiosaavn.com/song"));
    } catch {
      return [];
    }
  });
  const [currentSongIndex, setCurrentSongIndex] = useState(() => {
    try {
      const saved = localStorage.getItem("rhythmbox_queue_index");
      return saved ? parseInt(saved, 10) : -1;
    } catch {
      return -1;
    }
  });
  const currentSongIndexRef = useRef(currentSongIndex);
  useEffect(() => {
    currentSongIndexRef.current = currentSongIndex;
  }, [currentSongIndex]);
  const lastAutoAdvanceTimeRef = useRef(0);
  const [currentSong, setCurrentSong] = useState(() => {
    try {
      const saved = localStorage.getItem("rhythmbox_current_song");
      if (saved) {
        const parsed = JSON.parse(saved);
        const norm = normalizeSong(parsed);
        if (norm && norm.url && !norm.url.includes("jiosaavn.com/song")) {
          return norm;
        }
      }
    } catch {
      // Ignore
    }
    return {
      id: "",
      title: "",
      artist: "",
      album: "",
      image: "",
      url: "",
    };
  });

  // Audio Playback Time State (for components using AudioPlaybackStateContext)
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Home Page Data State
  const [songs, setSongs] = useState([]);
  const [homePlaylists, setHomePlaylists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [shuffle, setShuffle] = useState(() => {
    return localStorage.getItem("rhythmbox_shuffle") === "true";
  });
  const [repeat, setRepeat] = useState(() => {
    const saved = localStorage.getItem("rhythmbox_repeat");
    return saved ? parseInt(saved, 10) : 0;
  }); // 0: off, 1: all, 2: one

  const [playbackSpeed, setPlaybackSpeedState] = useState(1);
  const [crossfadeEnabled, setCrossfadeEnabledState] = useState(false);

  // --- User Data Persistence ---
  const [history, setHistory] = useState(() => {
    try {
      const saved = localStorage.getItem("rhythmbox_history");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [favorites, setFavorites] = useState(() => {
    try {
      const saved = localStorage.getItem("rhythmbox_favorites");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [playlists, setPlaylists] = useState(() => {
    try {
      const saved = localStorage.getItem("rhythmbox_playlists");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [searchHistory, setSearchHistory] = useState(() => {
    try {
      const saved = localStorage.getItem("rhythmbox_search_history");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const { addToast } = useToast();

  // Reference for backward compatibility with components using audioRef.current
  const audioRefProxy = useRef({
    get currentTime() {
      return audioEngine.activeAudio.currentTime;
    },
    set currentTime(val) {
      audioEngine.seek(val);
    },
    get duration() {
      return audioEngine.activeAudio.duration || 0;
    },
    get volume() {
      return audioEngine.targetVolume;
    },
    set volume(val) {
      audioEngine.setVolume(val);
    },
    get playbackRate() {
      return audioEngine.playbackRate;
    },
    set playbackRate(val) {
      audioEngine.setPlaybackRate(val);
    },
    play() {
      return audioEngine.resume();
    },
    pause() {
      audioEngine.pause();
    },
  });

  // Keep audioEngine settings in sync with initial states
  useEffect(() => {
    audioEngine.setVolume(volume);
    audioEngine.setCrossfade(crossfadeEnabled, 2.0);
    audioEngine.setPlaybackRate(playbackSpeed);
  }, [volume, crossfadeEnabled, playbackSpeed]);

  // Subscribe to audioEngine time updates (throttled to 4Hz for React state, while audioEngine itself handles precise playback)
  useEffect(() => {
    let lastUpdate = 0;
    const unsubscribe = audioEngine.subscribeTime(({ currentTime: time, duration: dur }) => {
      const now = Date.now();
      // Throttle React state updates to ~250ms to prevent high-frequency re-renders
      if (now - lastUpdate > 250 || time === 0) {
        lastUpdate = now;
        setCurrentTime(time);
        setDuration(dur);
      }
    });

    const unsubscribeState = audioEngine.subscribeState(({ isPlaying: enginePlaying }) => {
      setIsPlaying(enginePlaying);
    });

    return () => {
      unsubscribe();
      unsubscribeState();
    };
  }, []);

  // Save persistence states
  useEffect(() => {
    localStorage.setItem("rhythmbox_volume", volume.toString());
  }, [volume]);

  useEffect(() => {
    localStorage.setItem("rhythmbox_shuffle", shuffle.toString());
  }, [shuffle]);

  useEffect(() => {
    localStorage.setItem("rhythmbox_repeat", repeat.toString());
  }, [repeat]);

  useEffect(() => {
    localStorage.setItem("rhythmbox_crossfade", crossfadeEnabled.toString());
  }, [crossfadeEnabled]);

  useEffect(() => {
    localStorage.setItem("rhythmbox_history", JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    localStorage.setItem("rhythmbox_favorites", JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem("rhythmbox_playlists", JSON.stringify(playlists));
  }, [playlists]);

  useEffect(() => {
    localStorage.setItem("rhythmbox_search_history", JSON.stringify(searchHistory));
  }, [searchHistory]);

  useEffect(() => {
    if (queue && queue.length > 0) {
      localStorage.setItem("rhythmbox_queue", JSON.stringify(queue.slice(0, 100)));
      localStorage.setItem("rhythmbox_queue_index", currentSongIndex.toString());
    }
  }, [queue, currentSongIndex]);

  useEffect(() => {
    if (currentSong && currentSong.id) {
      localStorage.setItem("rhythmbox_current_song", JSON.stringify(currentSong));
    }
  }, [currentSong]);

  // Clean title helper
  const cleanTitle = useCallback((title) => {
    if (!title) return "";
    let cleaned = String(title).replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    cleaned = cleaned.replace(/\s*\(.*?\)\s*/g, " ").trim();
    return cleaned;
  }, []);

  const addToHistory = useCallback((song) => {
    if (!song || !song.id) return;
    setHistory((prev) => {
      const filtered = prev.filter((s) => s.id !== song.id);
      return [song, ...filtered].slice(0, 50);
    });
  }, []);

  const toggleFavorite = useCallback((song) => {
    if (!song || !song.id) return;
    setFavorites((prev) => {
      const isFav = prev.some((s) => s.id === song.id);
      if (isFav) {
        addToast("Removed from Favorites", "info");
        return prev.filter((s) => s.id !== song.id);
      } else {
        addToast("Added to Favorites", "success");
        return [song, ...prev];
      }
    });
  }, [addToast]);

  const createPlaylist = useCallback((name) => {
    const trimmed = name?.trim();
    if (!trimmed) return;
    const newPlaylist = {
      id: Date.now().toString(),
      name: trimmed,
      songs: [],
    };
    setPlaylists((prev) => [...prev, newPlaylist]);
    addToast(`Playlist "${trimmed}" created`, "success");
  }, [addToast]);

  const addToPlaylist = useCallback((playlistId, song) => {
    if (!song || !playlistId) return;
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id === playlistId) {
          const exists = pl.songs.some((s) => s.id === song.id);
          if (exists) {
            addToast("Song already in playlist", "info");
            return pl;
          }
          return { ...pl, songs: [...pl.songs, song] };
        }
        return pl;
      })
    );
    addToast("Added to playlist", "success");
  }, [addToast]);

  const removeFromPlaylist = useCallback((playlistId, songId) => {
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId
          ? { ...pl, songs: pl.songs.filter((s) => s.id !== songId) }
          : pl
      )
    );
  }, []);

  const deletePlaylist = useCallback((playlistId) => {
    setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
  }, []);

  const addToSearchHistory = useCallback((query) => {
    const trimmed = query?.trim();
    if (!trimmed) return;
    setSearchHistory((prev) => [trimmed, ...prev.filter((q) => q !== trimmed)].slice(0, 10));
  }, []);

  const removeFromSearchHistory = useCallback((query) => {
    setSearchHistory((prev) => prev.filter((q) => q !== query));
  }, []);

  // Initial Data Fetching via High-Performance API Client
  useEffect(() => {
    let isMounted = true;

    const loadHomeData = async () => {
      try {
        setLoading(true);
        const [fetchedSongs, fetchedPlaylists] = await Promise.all([
          api.getTrendingSongs(),
          api.getFeaturedPlaylists(),
        ]);

        if (!isMounted) return;

        setSongs(fetchedSongs);
        setHomePlaylists(fetchedPlaylists);

        // If no queue saved from previous session, initialize with trending
        setQueueState((prevQueue) => {
          if (prevQueue.length === 0 && fetchedSongs.length > 0) {
            const normalizedTrending = fetchedSongs.map(normalizeSong).filter((s) => s && s.url);
            setCurrentSong((prevSong) => {
              if (!prevSong?.id && normalizedTrending.length > 0) {
                return normalizedTrending[0];
              }
              return prevSong;
            });
            setCurrentSongIndex(0);
            return normalizedTrending;
          }
          return prevQueue;
        });
      } catch (err) {
        if (isMounted) {
          console.error("Failed to load home data:", err);
          setError("Failed to load music data. Please check your connection.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadHomeData();

    return () => {
      isMounted = false;
    };
  }, []);

  // Song playback action with safe normalization and queue synchronization
  const playSong = useCallback((rawSong, options = {}, forcedIndex = undefined) => {
    if (!rawSong) return;
    const song = normalizeSong(rawSong);
    if (!song || !song.url || song.url.includes("jiosaavn.com/song")) {
      console.warn("Attempted to play track without valid audio URL:", rawSong);
      return;
    }

    setCurrentSong(song);
    addToHistory(song);

    if (forcedIndex !== undefined && forcedIndex >= 0) {
      currentSongIndexRef.current = forcedIndex;
      setCurrentSongIndex(forcedIndex);
    } else {
      setQueueState((prevQueue) => {
        const matchIndex = prevQueue.findIndex((q) => String(q.id) === String(song.id));
        if (matchIndex !== -1) {
          currentSongIndexRef.current = matchIndex;
          setCurrentSongIndex(matchIndex);
          return prevQueue;
        }
        const insertAt = currentSongIndexRef.current >= 0 && currentSongIndexRef.current < prevQueue.length
          ? currentSongIndexRef.current + 1
          : prevQueue.length;
        const nextQueue = [
          ...prevQueue.slice(0, insertAt),
          song,
          ...prevQueue.slice(insertAt),
        ];
        currentSongIndexRef.current = insertAt;
        setCurrentSongIndex(insertAt);
        return nextQueue;
      });
    }

    audioEngine.playTrack(song, options);
  }, [addToHistory]);

  const togglePlayPause = useCallback(() => {
    if ((!currentSong.url || currentSong.url.includes("jiosaavn.com/song")) && queue.length > 0) {
      const activeIdx = currentSongIndexRef.current >= 0 && currentSongIndexRef.current < queue.length
        ? currentSongIndexRef.current
        : 0;
      const s = normalizeSong(queue[activeIdx]);
      if (s && s.url && !s.url.includes("jiosaavn.com/song")) {
        playSong(s, {}, activeIdx);
        return;
      }
    }
    audioEngine.togglePlayPause();
  }, [currentSong, queue, playSong]);

  // Next / Previous song resolution
  // direction: +1 for Next, -1 for Previous
  // isAutoEnd: true when called automatically upon track end
  const getNextTrackInfo = useCallback((direction = 1, isAutoEnd = false) => {
    if (!queue || queue.length === 0) return null;

    let nextIndex;
    const baseIndex = currentSongIndexRef.current >= 0 ? currentSongIndexRef.current : 0;

    // 1. Repeat ONE (repeat === 2) when track ended automatically
    if (repeat === 2 && isAutoEnd) {
      nextIndex = baseIndex;
    }
    // 2. Shuffle mode: pick a random track distinct from current
    else if (shuffle && queue.length > 1) {
      let randIndex;
      do {
        randIndex = Math.floor(Math.random() * queue.length);
      } while (randIndex === baseIndex);
      nextIndex = randIndex;
    }
    // 3. Sequential navigation
    else {
      nextIndex = baseIndex + direction;

      if (repeat === 1) {
        // Repeat ALL: wrap around
        if (nextIndex >= queue.length) nextIndex = 0;
        if (nextIndex < 0) nextIndex = queue.length - 1;
      } else if (repeat === 2 && !isAutoEnd) {
        // Repeat ONE but user manually clicked Next/Prev: advance with wrap
        if (nextIndex >= queue.length) nextIndex = 0;
        if (nextIndex < 0) nextIndex = queue.length - 1;
      } else {
        // Repeat OFF (repeat === 0): stop at queue boundaries
        if (nextIndex < 0 || nextIndex >= queue.length) {
          return null;
        }
      }
    }

    // Find next playable track with valid audio URL
    let steps = 0;
    while (steps < queue.length) {
      if (nextIndex < 0 || nextIndex >= queue.length) {
        if (repeat === 1) {
          nextIndex = nextIndex < 0 ? queue.length - 1 : 0;
        } else {
          break;
        }
      }
      const raw = queue[nextIndex];
      const norm = normalizeSong(raw);
      if (norm && norm.url && !norm.url.includes("jiosaavn.com/song")) {
        return {
          index: nextIndex,
          song: norm,
        };
      }
      steps++;
      nextIndex += direction;
    }

    return null;
  }, [queue, shuffle, repeat]);

  const playNextSong = useCallback((isAutoEnd = false) => {
    if (isAutoEnd) {
      const now = Date.now();
      if (now - lastAutoAdvanceTimeRef.current < 1500) {
        console.warn("[PlayerContext] Discarding duplicate auto-advance within 1.5s");
        return;
      }
      lastAutoAdvanceTimeRef.current = now;
    }

    const next = getNextTrackInfo(1, isAutoEnd);
    if (next && next.song) {
      currentSongIndexRef.current = next.index;
      setCurrentSongIndex(next.index);
      playSong(next.song, {}, next.index);
    } else {
      audioEngine.pause();
      setIsPlaying(false);
    }
  }, [getNextTrackInfo, playSong]);

  const playPreviousSong = useCallback(() => {
    // If track has been playing for more than 3 seconds, restart it
    if (audioEngine.currentTime > 3) {
      audioEngine.seek(0);
      return;
    }
    const prev = getNextTrackInfo(-1, false);
    if (prev && prev.song) {
      currentSongIndexRef.current = prev.index;
      setCurrentSongIndex(prev.index);
      playSong(prev.song, {}, prev.index);
    } else {
      audioEngine.seek(0);
    }
  }, [getNextTrackInfo, playSong]);

  // Preload next track whenever current song or queue changes
  useEffect(() => {
    const next = getNextTrackInfo(1, true);
    if (next && next.song) {
      api.prefetchNextTrack(next.song);
    }
  }, [currentSong, queue, getNextTrackInfo]);

  // Set audio engine callbacks
  useEffect(() => {
    audioEngine.onEndedCallback = () => {
      playNextSong(true);
    };

    audioEngine.onErrorCallback = (err) => {
      console.warn("AudioEngine error callback:", err);
      const now = Date.now();
      if (now - lastAutoAdvanceTimeRef.current < 2000) return;
      lastAutoAdvanceTimeRef.current = now;
      addToast("Playback issue on current track. Skipping...", "error");
      playNextSong(true);
    };
  }, [playNextSong, addToast]);

  const setVolume = useCallback((val) => {
    setVolumeState(val);
    audioEngine.setVolume(val);
  }, []);

  const toggleShuffle = useCallback(() => {
    setShuffle((prev) => {
      const next = !prev;
      addToast(next ? "Shuffle turned ON" : "Shuffle turned OFF", "info");
      return next;
    });
  }, [addToast]);

  const toggleRepeat = useCallback(() => {
    setRepeat((prev) => {
      const next = (prev + 1) % 3;
      const labels = ["Repeat OFF", "Repeat ALL", "Repeat ONE"];
      addToast(labels[next], "info");
      return next;
    });
  }, [addToast]);

  const changePlaybackSpeed = useCallback((speed) => {
    setPlaybackSpeedState(speed);
    audioEngine.setPlaybackRate(speed);
  }, []);

  const setCrossfadeEnabled = useCallback((enabled) => {
    setCrossfadeEnabledState(enabled);
    audioEngine.setCrossfade(enabled, 2.0);
  }, []);

  const setQueue = useCallback((newQueue) => {
    const normalized = (newQueue || []).map(normalizeSong).filter((s) => s && s.url);
    setQueueState(normalized);
  }, []);

  const addToQueue = useCallback((rawSong) => {
    const song = normalizeSong(rawSong);
    if (!song) return;
    setQueueState((prev) => [...prev, song]);
    addToast("Added to queue", "success");
  }, [addToast]);

  const removeFromQueue = useCallback((index) => {
    setQueueState((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const reorderQueue = useCallback((newQueue) => {
    setQueueState(newQueue);
  }, []);

  // --- Media Session API Integration ---
  useEffect(() => {
    if ("mediaSession" in navigator && currentSong.id) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: cleanTitle(currentSong.title),
        artist: currentSong.artist || "Unknown Artist",
        album: currentSong.album || "RhythmBox",
        artwork: [
          { src: currentSong.image || "/pwa-192x192.png", sizes: "96x96", type: "image/jpeg" },
          { src: currentSong.image || "/pwa-512x512.png", sizes: "512x512", type: "image/jpeg" },
        ],
      });

      navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";

      const actionHandlers = [
        ["play", togglePlayPause],
        ["pause", togglePlayPause],
        ["previoustrack", playPreviousSong],
        ["nexttrack", playNextSong],
        ["seekforward", () => audioEngine.seek(audioEngine.currentTime + 10)],
        ["seekbackward", () => audioEngine.seek(audioEngine.currentTime - 10)],
        ["seekto", (details) => {
          if (details.seekTime !== undefined) audioEngine.seek(details.seekTime);
        }],
        ["stop", () => {
          audioEngine.pause();
          setIsPlaying(false);
        }],
      ];

      actionHandlers.forEach(([action, handler]) => {
        try {
          navigator.mediaSession.setActionHandler(action, handler);
        } catch {
          // Unsupported actions safely caught
        }
      });
    }
  }, [currentSong, isPlaying, togglePlayPause, playNextSong, playPreviousSong, cleanTitle]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;

      switch (e.code) {
        case "Space":
          e.preventDefault();
          togglePlayPause();
          break;
        case "ArrowRight":
          if (e.ctrlKey || e.metaKey) {
            playNextSong();
          } else {
            audioEngine.seek(audioEngine.currentTime + 5);
          }
          break;
        case "ArrowLeft":
          if (e.ctrlKey || e.metaKey) {
            playPreviousSong();
          } else {
            audioEngine.seek(audioEngine.currentTime - 5);
          }
          break;
        case "ArrowUp":
          e.preventDefault();
          setVolume(Math.min(volume + 0.1, 1));
          break;
        case "ArrowDown":
          e.preventDefault();
          setVolume(Math.max(volume - 0.1, 0));
          break;
        case "KeyM":
          setVolume(volume > 0 ? 0 : 1);
          break;
        case "KeyJ":
          audioEngine.seek(Math.max(0, (audioEngine.currentTime || 0) - 5));
          break;
        case "KeyL":
          audioEngine.seek(Math.min(audioEngine.duration || Infinity, (audioEngine.currentTime || 0) + 5));
          break;
        case "KeyN":
          playNextSong();
          break;
        case "KeyP":
          playPreviousSong();
          break;
        case "KeyF":
          setIsFullScreen((prev) => !prev);
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [togglePlayPause, playNextSong, playPreviousSong, volume, setVolume]);

  // Memoized State Context (re-renders only when player properties change, NOT on animation frames)
  const stateValue = useMemo(() => ({
    isPlaying,
    isFullScreen,
    volume,
    currentSong,
    currentSongIndex,
    songs,
    homePlaylists,
    loading,
    error,
    queue,
    shuffle,
    repeat,
    playbackSpeed,
    crossfadeEnabled,
    history,
    favorites,
    playlists,
    searchHistory,
  }), [
    isPlaying,
    isFullScreen,
    volume,
    currentSong,
    currentSongIndex,
    songs,
    homePlaylists,
    loading,
    error,
    queue,
    shuffle,
    repeat,
    playbackSpeed,
    crossfadeEnabled,
    history,
    favorites,
    playlists,
    searchHistory,
  ]);

  // Memoized Dispatch Context (stable callbacks)
  const dispatchValue = useMemo(() => ({
    setIsFullScreen,
    setVolume,
    togglePlayPause,
    playSong,
    playNextSong,
    playPreviousSong,
    cleanTitle,
    setQueue,
    addToQueue,
    removeFromQueue,
    reorderQueue,
    toggleShuffle,
    toggleRepeat,
    changePlaybackSpeed,
    setCrossfadeEnabled,
    addToHistory,
    toggleFavorite,
    createPlaylist,
    addToPlaylist,
    removeFromPlaylist,
    deletePlaylist,
    addToSearchHistory,
    removeFromSearchHistory,
    audioRef: audioRefProxy,
  }), [
    setIsFullScreen,
    setVolume,
    togglePlayPause,
    playSong,
    playNextSong,
    playPreviousSong,
    cleanTitle,
    setQueue,
    addToQueue,
    removeFromQueue,
    reorderQueue,
    toggleShuffle,
    toggleRepeat,
    changePlaybackSpeed,
    setCrossfadeEnabled,
    addToHistory,
    toggleFavorite,
    createPlaylist,
    addToPlaylist,
    removeFromPlaylist,
    deletePlaylist,
    addToSearchHistory,
    removeFromSearchHistory,
  ]);

  // Unified backward compatible value
  const unifiedValue = useMemo(() => ({
    ...stateValue,
    ...dispatchValue,
  }), [stateValue, dispatchValue]);

  const playbackStateValue = useMemo(() => ({
    currentTime,
    duration,
  }), [currentTime, duration]);

  return (
    <PlayerStateContext.Provider value={stateValue}>
      <PlayerDispatchContext.Provider value={dispatchValue}>
        <PlayerContext.Provider value={unifiedValue}>
          <AudioPlaybackStateContext.Provider value={playbackStateValue}>
            {children}
          </AudioPlaybackStateContext.Provider>
        </PlayerContext.Provider>
      </PlayerDispatchContext.Provider>
    </PlayerStateContext.Provider>
  );
};

export default PlayerContext;
