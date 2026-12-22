import { describe, it, expect, beforeEach } from 'vitest';
import { detectInstrumentalBreak, buildTrackPrefsKey } from './useLyricsSync';
import {
  getTrackLyricsPrefs,
  setTrackLyricsPrefs,
  clearMemoryCaches,
} from '../../services/lyrics/cache';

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

describe('useLyricsSync helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    clearMemoryCaches();
  });

  it('detects long instrumental intros (>5000ms) with clamped progress', () => {
    const lines = [
      { timeMs: 12000, durationMs: 3000, text: 'First vocal line', syllables: [] },
      { timeMs: 16000, durationMs: 3000, text: 'Second vocal line', syllables: [] },
    ];

    const intro = detectInstrumentalBreak(lines, 6000);
    expect(intro).toEqual({
      type: 'intro',
      startMs: 0,
      endMs: 12000,
      progress: 0.5,
    });

    expect(detectInstrumentalBreak(lines, 12000)).toBeNull();
  });

  it('detects long interludes (>5000ms) after syllable vocal end and ignores short gaps', () => {
    const lines = [
      {
        timeMs: 10000,
        durationMs: 25000,
        text: 'Short chorus',
        syllables: [
          { timeMs: 10000, durationMs: 900, text: 'Short' },
          { timeMs: 10900, durationMs: 900, text: 'chorus' },
        ],
      },
      { timeMs: 35000, durationMs: 3000, text: 'Back after solo', syllables: [] },
      { timeMs: 38500, durationMs: 3000, text: 'Short gap next', syllables: [] },
    ];

    // Still singing at 11200ms
    expect(detectInstrumentalBreak(lines, 11200)).toBeNull();

    // Vocal ended at 11800ms, next line starts at 35000ms (23200ms gap)
    const interlude = detectInstrumentalBreak(lines, 23400);
    expect(interlude?.type).toBe('interlude');
    expect(interlude?.startMs).toBe(11800);
    expect(interlude?.endMs).toBe(35000);
    expect(interlude?.progress).toBeCloseTo(0.5, 2);

    // Short gap (500ms) between line 1 and line 2 returns null
    expect(detectInstrumentalBreak(lines, 38200)).toBeNull();
  });

  it('isolates sync offsets per track via cache helpers', () => {
    const keyA = buildTrackPrefsKey({ title: 'Song A', artist: 'Artist One', duration: 200 });
    const keyB = buildTrackPrefsKey({ title: 'Song B', artist: 'Artist Two', duration: 220 });

    setTrackLyricsPrefs(keyA, { syncOffsetMs: -500 });
    setTrackLyricsPrefs(keyB, { syncOffsetMs: 750 });

    expect(getTrackLyricsPrefs(keyA)?.syncOffsetMs).toBe(-500);
    expect(getTrackLyricsPrefs(keyB)?.syncOffsetMs).toBe(750);
  });
});
