/**
 * Custom React Hook: useLyrics(track)
 * Follows the strict state machine:
 * idle | loading | success { lines, isSynced, isWordSynced, plainLyrics, isInstrumental, source } | empty | error { message }
 * Features:
 * - Start fetching after track begins with a short debounce
 * - 400ms delayed spinner: keeps previous lyrics on screen until 400ms passes
 * - Strict race condition check: verifies request belongs to current track
 * - AbortController per request, canceled on track change
 * - refresh() action that bypasses cache
 * - Provider switching with persistent preferred provider
 * - setCustomLyrics(text) action for user uploaded/pasted lyrics
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { fetchLyricsForTrack } from '../services/lyricsProviders';
import { parseUserLyrics } from '../services/lyricsProviders/userLyricsProvider';

export function useLyrics(currentTrack, _isPlaying = true) {
  const [state, setState] = useState({
    status: 'idle', // 'idle' | 'loading' | 'success' | 'empty' | 'error'
    data: null,
    error: null,
    showSpinner: false,
  });

  const [preferredProvider, setPreferredProvider] = useState(() => {
    try {
      return localStorage.getItem('rhythmbox_lyrics_provider') || 'auto';
    } catch {
      return 'auto';
    }
  });

  const activeTrackRef = useRef(null);
  const abortControllerRef = useRef(null);
  const spinnerTimerRef = useRef(null);
  const debounceTimerRef = useRef(null);
  const providerRef = useRef(preferredProvider);
  providerRef.current = preferredProvider;

  const fetchLyrics = useCallback(async (track, bypassCache = false, providerOverride = null) => {
    if (!track || (!track.title && !track.name)) {
      setState({ status: 'idle', data: null, error: null, showSpinner: false });
      return;
    }

    // Abort previous in-flight request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const trackId = String(track.id || track.title || '');
    activeTrackRef.current = trackId;

    // Delayed spinner: show spinner ONLY if request takes > 400ms
    if (spinnerTimerRef.current) clearTimeout(spinnerTimerRef.current);
    spinnerTimerRef.current = setTimeout(() => {
      if (activeTrackRef.current === trackId) {
        setState((prev) => ({ ...prev, showSpinner: true }));
      }
    }, 400);

    setState((prev) => ({
      ...prev,
      status: 'loading',
      error: null,
      showSpinner: false,
    }));

    try {
      const activeProvider = providerOverride || providerRef.current || 'auto';
      const result = await fetchLyricsForTrack(track, {
        bypassCache,
        signal: controller.signal,
        preferredProvider: activeProvider,
      });

      // Strict check: make sure the returned result still belongs to the current track
      if (activeTrackRef.current !== trackId || controller.signal.aborted) {
        return;
      }

      if (spinnerTimerRef.current) clearTimeout(spinnerTimerRef.current);

      if (result) {
        setState({
          status: 'success',
          data: result,
          error: null,
          showSpinner: false,
        });
      } else {
        setState({
          status: 'empty',
          data: null,
          error: null,
          showSpinner: false,
        });
      }
    } catch (err) {
      if (activeTrackRef.current === trackId && !controller.signal.aborted) {
        if (spinnerTimerRef.current) clearTimeout(spinnerTimerRef.current);
        setState({
          status: 'error',
          data: null,
          error: err.message || 'Failed to load lyrics',
          showSpinner: false,
        });
      }
    }
  }, []);

  // Fetch when track changes with short debounce
  useEffect(() => {
    if (!currentTrack || (!currentTrack.title && !currentTrack.name)) {
      setState({ status: 'idle', data: null, error: null, showSpinner: false });
      return;
    }

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

    debounceTimerRef.current = setTimeout(() => {
      fetchLyrics(currentTrack, false);
    }, 200);

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (abortControllerRef.current) abortControllerRef.current.abort();
      if (spinnerTimerRef.current) clearTimeout(spinnerTimerRef.current);
    };
  }, [currentTrack, fetchLyrics]);

  // Refresh action (bypasses cache)
  const refresh = useCallback((bypassCache = true) => {
    if (currentTrack) {
      fetchLyrics(currentTrack, bypassCache);
    }
  }, [currentTrack, fetchLyrics]);

  // Change lyrics provider action
  const changeProvider = useCallback((newProvider) => {
    setPreferredProvider(newProvider);
    try {
      localStorage.setItem('rhythmbox_lyrics_provider', newProvider);
    } catch {
      // Ignore localStorage error
    }
    if (currentTrack) {
      fetchLyrics(currentTrack, true, newProvider);
    }
  }, [currentTrack, fetchLyrics]);

  // Set user custom lyrics (.lrc or plain text)
  const setCustomLyrics = useCallback((rawText) => {
    const parsed = parseUserLyrics(rawText, 'Custom Upload');
    if (parsed) {
      setState({
        status: 'success',
        data: parsed,
        error: null,
        showSpinner: false,
      });
    }
  }, []);

  return {
    status: state.status,
    lyrics: state.data,
    error: state.error,
    isLoading: state.status === 'loading',
    showSpinner: state.showSpinner,
    preferredProvider,
    changeProvider,
    refresh,
    setCustomLyrics,
  };
}

export default useLyrics;
