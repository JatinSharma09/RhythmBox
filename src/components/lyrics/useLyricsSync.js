import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import audioEngine from '../../services/audioEngine';
import { activeLineIndex } from '../../services/lyrics/parser';
import {
  buildCacheKey,
  getTrackLyricsPrefs,
  setTrackLyricsPrefs,
} from '../../services/lyrics/cache';

const INTERLUDE_MIN_GAP_MS = 5000;
const USER_SCROLL_RESUME_MS = 4500;

/**
 * Pure helper detecting long instrumental intros or interludes (>5s vocal gap).
 * Returns `{ type, startMs, endMs, progress }` or `null`.
 */
export function detectInstrumentalBreak(lines, positionMs) {
  if (!Array.isArray(lines) || lines.length === 0 || !Number.isFinite(positionMs)) {
    return null;
  }

  // Long intro before the first vocal line
  const firstStart = lines[0].timeMs;
  if (firstStart > INTERLUDE_MIN_GAP_MS && positionMs < firstStart) {
    const progress = Math.min(1, Math.max(0, positionMs / firstStart));
    return { type: 'intro', startMs: 0, endMs: firstStart, progress };
  }

  const idx = activeLineIndex(lines, positionMs);
  if (idx < 0 || idx >= lines.length - 1) return null;

  const line = lines[idx];
  const nextLine = lines[idx + 1];
  let vocalEndMs;

  if (Array.isArray(line.syllables) && line.syllables.length > 0) {
    const lastSyl = line.syllables[line.syllables.length - 1];
    vocalEndMs = Math.min(nextLine.timeMs, lastSyl.timeMs + Math.max(50, lastSyl.durationMs || 0));
  } else {
    vocalEndMs = Math.min(nextLine.timeMs, line.timeMs + Math.min(line.durationMs || 4000, 4500));
  }

  const gapMs = nextLine.timeMs - vocalEndMs;
  if (gapMs > INTERLUDE_MIN_GAP_MS && positionMs >= vocalEndMs && positionMs < nextLine.timeMs) {
    const progress = Math.min(1, Math.max(0, (positionMs - vocalEndMs) / gapMs));
    return { type: 'interlude', startMs: vocalEndMs, endMs: nextLine.timeMs, progress };
  }

  return null;
}

export function buildTrackPrefsKey(song) {
  if (!song) return '';
  const artist = song.artist || song.artists?.primary?.[0]?.name || '';
  const title = song.title || song.name || '';
  const album = (typeof song.album === 'object' ? song.album?.name : song.album) || '';
  const duration = Math.round(Number(song.duration) || 0);
  if (!title) return '';
  return buildCacheKey(artist, title, album, duration);
}

/**
 * Zero-idle-drain lyrics synchronization hook:
 * - Runs `requestAnimationFrame` ONLY when `isPlaying && isActiveView && lyrics?.isSynced && !document.hidden`
 * - Performs one synchronous sync on pause, seek, track change, or view activation
 * - Caches active line `[data-syllable]` DOM nodes & last written `--syllable-fill` values
 * - Isolates `syncOffsetMs` per track using `cache.js` (`getTrackLyricsPrefs` / `setTrackLyricsPrefs`)
 * - Snaps instantly on initial mount / track change, then scrolls smoothly on line transitions
 */
export function useLyricsSync({
  currentSong,
  lyrics,
  isPlaying,
  isActiveView,
  wordByWordMode,
  containerRef,
  lineElementsRef,
  onUserScrollingChange,
}) {
  const trackKey = useMemo(() => buildTrackPrefsKey(currentSong), [currentSong]);

  const [syncOffsetMs, setSyncOffsetMs] = useState(() => {
    const prefs = trackKey ? getTrackLyricsPrefs(trackKey) : null;
    return prefs?.syncOffsetMs ?? 0;
  });
  const [currentLineIndex, setCurrentLineIndex] = useState(-1);
  const [instrumentalBreak, setInstrumentalBreak] = useState(null);
  const [isUserScrolling, setIsUserScrolling] = useState(false);

  const activeLineIndexRef = useRef(-1);
  const syncOffsetRef = useRef(syncOffsetMs);
  syncOffsetRef.current = syncOffsetMs;

  const rafIdRef = useRef(null);
  const userScrollTimeoutRef = useRef(null);
  const snappedTrackRef = useRef('');
  const syllableElsRef = useRef([]);
  const lastFillsRef = useRef([]);
  const lastBreakTypeRef = useRef('');
  const lastBreakBucketRef = useRef(-1);

  // Load isolated per-track offset when switching songs
  useEffect(() => {
    const prefs = trackKey ? getTrackLyricsPrefs(trackKey) : null;
    const nextOffset = prefs?.syncOffsetMs ?? 0;
    setSyncOffsetMs(nextOffset);
    syncOffsetRef.current = nextOffset;
    activeLineIndexRef.current = -1;
    syllableElsRef.current = [];
    lastFillsRef.current = [];
    lastBreakTypeRef.current = '';
    lastBreakBucketRef.current = -1;
    setCurrentLineIndex(-1);
    setInstrumentalBreak(null);
    setIsUserScrolling(false);
    snappedTrackRef.current = '';
  }, [trackKey]);

  useEffect(() => {
    onUserScrollingChange?.(isUserScrolling);
  }, [isUserScrolling, onUserScrollingChange]);

  const updateOffset = useCallback(
    (nextOffset) => {
      const clamped = Math.max(-10000, Math.min(10000, Math.round(Number(nextOffset) || 0)));
      setSyncOffsetMs(clamped);
      syncOffsetRef.current = clamped;
      if (trackKey) {
        setTrackLyricsPrefs(trackKey, { syncOffsetMs: clamped });
      }
    },
    [trackKey]
  );

  // Cache syllable DOM elements whenever active line changes (zero querySelectorAll inside RAF)
  useEffect(() => {
    if (!wordByWordMode || currentLineIndex < 0) {
      syllableElsRef.current = [];
      lastFillsRef.current = [];
      return;
    }
    const lineEl = lineElementsRef.current.get(currentLineIndex);
    if (!lineEl) {
      syllableElsRef.current = [];
      lastFillsRef.current = [];
      return;
    }
    syllableElsRef.current = Array.from(lineEl.querySelectorAll('[data-syllable]'));
    lastFillsRef.current = syllableElsRef.current.map(() => '');
  }, [currentLineIndex, wordByWordMode, lyrics, lineElementsRef]);

  const syncFrame = useCallback(() => {
    const lines = lyrics?.lines;
    if (!lyrics?.isSynced || !Array.isArray(lines) || lines.length === 0) return;

    const audioTimeSec = audioEngine.activeAudio ? audioEngine.activeAudio.currentTime : audioEngine.currentTime || 0;
    const positionMs = audioTimeSec * 1000 - syncOffsetRef.current;

    const idx = activeLineIndex(lines, positionMs);
    if (idx !== activeLineIndexRef.current) {
      activeLineIndexRef.current = idx;
      setCurrentLineIndex(idx);
    }

    // Update instrumental break only when crossing a bucket (~5% progress step) to prevent 60fps React renders
    const brk = detectInstrumentalBreak(lines, positionMs);
    if (brk) {
      const bucket = Math.round(brk.progress * 20);
      if (brk.type !== lastBreakTypeRef.current || bucket !== lastBreakBucketRef.current) {
        lastBreakTypeRef.current = brk.type;
        lastBreakBucketRef.current = bucket;
        setInstrumentalBreak(brk);
      }
    } else if (lastBreakTypeRef.current !== '') {
      lastBreakTypeRef.current = '';
      lastBreakBucketRef.current = -1;
      setInstrumentalBreak(null);
    }

    // Zero-rerender word fill updates against cached DOM nodes
    if (wordByWordMode && idx >= 0 && syllableElsRef.current.length > 0) {
      const activeLine = lines[idx];
      const syllables = activeLine?.syllables || [];
      const els = syllableElsRef.current;
      const lastFills = lastFillsRef.current;

      for (let sIdx = 0; sIdx < syllables.length && sIdx < els.length; sIdx++) {
        const syl = syllables[sIdx];
        const start = syl.timeMs;
        const dur = Math.max(80, syl.durationMs || 80);
        const end = start + dur;

        let pct = 0;
        if (positionMs >= end) {
          pct = 100;
        } else if (positionMs > start) {
          pct = Math.min(100, Math.max(0, ((positionMs - start) / dur) * 100));
        }

        const formatted = pct === 0 || pct === 100 ? `${pct}%` : `${pct.toFixed(1)}%`;
        if (lastFills[sIdx] !== formatted) {
          lastFills[sIdx] = formatted;
          els[sIdx].style.setProperty('--syllable-fill', formatted);
        }
      }
    }
  }, [lyrics, wordByWordMode]);

  // Run RAF strictly while playing, active, synced, and tab visible
  useEffect(() => {
    const canSync = Boolean(isActiveView && lyrics?.isSynced && lyrics.lines?.length > 0);
    if (!canSync) {
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      return undefined;
    }

    // Always execute one synchronous position sync (accurate even while paused or on tab switch)
    syncFrame();

    const stopLoop = () => {
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };

    const startLoop = () => {
      stopLoop();
      if (!isPlaying || (typeof document !== 'undefined' && document.hidden)) return;
      const tick = () => {
        syncFrame();
        if (isPlaying && (typeof document === 'undefined' || !document.hidden)) {
          rafIdRef.current = requestAnimationFrame(tick);
        } else {
          rafIdRef.current = null;
        }
      };
      rafIdRef.current = requestAnimationFrame(tick);
    };

    startLoop();

    const handleVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        syncFrame();
        startLoop();
      }
    };

    const unsubTime = audioEngine.subscribeTime(() => {
      if (!isPlaying) syncFrame();
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      stopLoop();
      unsubTime();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [isPlaying, isActiveView, lyrics, syncFrame, syncOffsetMs]);

  const scrollToActiveLine = useCallback(
    (idx, behavior = 'smooth') => {
      const container = containerRef.current;
      const el = lineElementsRef.current.get(idx);
      if (!container || !el) return;
      const targetY =
        el.offsetTop - container.offsetTop - container.clientHeight * 0.36 + el.clientHeight / 2;
      container.scrollTo({
        top: Math.max(0, targetY),
        behavior,
      });
    },
    [containerRef, lineElementsRef]
  );

  // Instant snap on mount/track switch; smooth scroll on subsequent line changes
  useEffect(() => {
    if (!isActiveView || isUserScrolling || currentLineIndex < 0) return;
    const isInitialSnap = snappedTrackRef.current !== trackKey;
    snappedTrackRef.current = trackKey;
    scrollToActiveLine(currentLineIndex, isInitialSnap ? 'auto' : 'smooth');
  }, [currentLineIndex, isActiveView, isUserScrolling, trackKey, scrollToActiveLine]);

  const handleUserScroll = useCallback(() => {
    setIsUserScrolling(true);
    if (userScrollTimeoutRef.current) {
      clearTimeout(userScrollTimeoutRef.current);
    }
    userScrollTimeoutRef.current = setTimeout(() => {
      setIsUserScrolling(false);
    }, USER_SCROLL_RESUME_MS);
  }, []);

  const syncToActiveLine = useCallback(() => {
    if (userScrollTimeoutRef.current) {
      clearTimeout(userScrollTimeoutRef.current);
    }
    setIsUserScrolling(false);
    if (currentLineIndex >= 0) {
      scrollToActiveLine(currentLineIndex, 'smooth');
    }
  }, [currentLineIndex, scrollToActiveLine]);

  const handleLineClick = useCallback(
    (timeMs) => {
      if (!Number.isFinite(timeMs)) return;
      const targetSec = Math.max(0, (timeMs + syncOffsetRef.current) / 1000);
      audioEngine.seek(targetSec);
      if (!audioEngine.isPlaying && audioEngine.audio?.src) {
        audioEngine.resume();
      }
      if (userScrollTimeoutRef.current) {
        clearTimeout(userScrollTimeoutRef.current);
      }
      setIsUserScrolling(false);
      syncFrame();
    },
    [syncFrame]
  );

  useEffect(() => {
    return () => {
      if (userScrollTimeoutRef.current) clearTimeout(userScrollTimeoutRef.current);
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };
  }, []);

  return {
    trackKey,
    syncOffsetMs,
    updateOffset,
    currentLineIndex,
    instrumentalBreak,
    isUserScrolling,
    handleUserScroll,
    syncToActiveLine,
    handleLineClick,
    scrollToActiveLine,
  };
}

export default useLyricsSync;
