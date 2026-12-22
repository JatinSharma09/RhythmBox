import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  CACHE_SCHEMA_VERSION,
  buildCacheKey,
  getCachedLyrics,
  setCachedLyrics,
  isNegativelyCached,
  setNegativeCache,
  clearNegativeCache,
  getTrackLyricsPrefs,
  setTrackLyricsPrefs,
  clearMemoryCaches,
  getMemoryCacheSize,
} from './cache';

const store = new Map();
const mockStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, val) => store.set(key, String(val)),
  removeItem: (key) => store.delete(key),
  clear: () => store.clear(),
};

Object.defineProperty(globalThis, 'localStorage', {
  value: mockStorage,
  writable: true,
  configurable: true,
});

describe('lyrics/cache.js', () => {
  beforeEach(() => {
    localStorage.clear();
    clearMemoryCaches();
  });

  it('invalidates cached entries with stale schemaVersion', async () => {
    const key = buildCacheKey('Artist', 'Song', 'Album', 180);
    localStorage.setItem(
      `rhythmbox_lyric_${key}`,
      JSON.stringify({
        schemaVersion: CACHE_SCHEMA_VERSION - 1,
        updatedAt: Date.now(),
        data: { lines: [{ timeMs: 0, text: 'Stale' }], isSynced: true },
      })
    );

    const stale = await getCachedLyrics(key);
    expect(stale).toBeNull();
    expect(localStorage.getItem(`rhythmbox_lyric_${key}`)).toBeNull();

    const freshData = { lines: [{ timeMs: 0, text: 'Fresh' }], isSynced: true };
    await setCachedLyrics(key, freshData);
    clearMemoryCaches();

    const hit = await getCachedLyrics(key);
    expect(hit).toEqual(freshData);
  });

  it('caps in-memory cache at 100 entries with LRU eviction', async () => {
    for (let i = 0; i < 120; i++) {
      await setCachedLyrics(`track-${i}`, { lines: [{ timeMs: 0, text: `Line ${i}` }] });
    }
    expect(getMemoryCacheSize()).toBe(100);
  });

  it('supports negative cache TTL expiration and clearing', () => {
    vi.useFakeTimers();
    try {
      setNegativeCache('missing-track');
      expect(isNegativelyCached('missing-track')).toBe(true);

      vi.advanceTimersByTime(10 * 60 * 1000 + 1);
      expect(isNegativelyCached('missing-track')).toBe(false);

      setNegativeCache('missing-track-2');
      clearNegativeCache('missing-track-2');
      expect(isNegativelyCached('missing-track-2')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('persists per-track preferences and caps LRU list at 250 entries', () => {
    setTrackLyricsPrefs('song-a', { syncOffsetMs: 350, preferredProvider: 'LRCLIB' });
    expect(getTrackLyricsPrefs('song-a')).toEqual({
      syncOffsetMs: 350,
      preferredProvider: 'LRCLIB',
    });

    // Partial update preserves previous fields and clamps offset to [-10000, 10000]
    setTrackLyricsPrefs('song-a', { syncOffsetMs: 25000 });
    expect(getTrackLyricsPrefs('song-a')).toEqual({
      syncOffsetMs: 10000,
      preferredProvider: 'LRCLIB',
    });

    for (let i = 0; i < 255; i++) {
      setTrackLyricsPrefs(`track-${i}`, { syncOffsetMs: i });
    }
    expect(getTrackLyricsPrefs('song-a')).toBeNull();
    expect(getTrackLyricsPrefs('track-0')).toBeNull();
    expect(getTrackLyricsPrefs('track-254')).toEqual({
      syncOffsetMs: 254,
      preferredProvider: null,
    });
  });
});
