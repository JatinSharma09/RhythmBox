import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  runSecondaryRace,
  resetCircuitBreaker,
  isProviderCoolingDown,
} from './index';

function makeLines(count = 4, durationSec = 180) {
  const stepMs = Math.floor(((durationSec - 10) * 1000) / Math.max(1, count));
  return Array.from({ length: count }, (_, i) => ({
    timeMs: (i + 1) * stepMs,
    durationMs: 2500,
    text: `Line ${i + 1}`,
    syllables: [],
  }));
}

describe('lyricsProviders orchestrator', () => {
  beforeEach(() => {
    resetCircuitBreaker();
  });

  it('resolves immediately on first word-synced result and aborts slower providers', async () => {
    const slowAbort = vi.fn();
    const fastWordProvider = {
      name: 'FastWord',
      fetch: vi.fn(async () => ({
        lines: makeLines(4),
        isSynced: true,
        isWordSynced: true,
        source: 'FastWord',
      })),
    };
    const slowProvider = {
      name: 'SlowLine',
      fetch: vi.fn(
        (_q, signal) =>
          new Promise((resolve) => {
            signal.addEventListener('abort', () => {
              slowAbort(signal.reason);
              resolve(null);
            });
          })
      ),
    };

    const controller = new AbortController();
    const result = await runSecondaryRace(
      [fastWordProvider, slowProvider],
      { title: 'Test', artist: 'Artist' },
      180,
      controller.signal,
      500
    );

    expect(result?.source).toBe('FastWord');
    expect(slowAbort).toHaveBeenCalledWith('winner');
    expect(isProviderCoolingDown('SlowLine')).toBe(false);
  });

  it('waits short grace window for word-synced upgrade after a line-synced result arrives', async () => {
    vi.useFakeTimers();
    try {
      const lineProvider = {
        name: 'LineFirst',
        fetch: vi.fn(async () => ({
          lines: makeLines(4),
          isSynced: true,
          isWordSynced: false,
          source: 'LineFirst',
        })),
      };
      const wordProvider = {
        name: 'WordSecond',
        fetch: vi.fn(
          () =>
            new Promise((resolve) => {
              setTimeout(
                () =>
                  resolve({
                    lines: makeLines(4),
                    isSynced: true,
                    isWordSynced: true,
                    source: 'WordSecond',
                  }),
                100
              );
            })
        ),
      };

      const controller = new AbortController();
      const promise = runSecondaryRace(
        [lineProvider, wordProvider],
        { title: 'Test', artist: 'Artist' },
        180,
        controller.signal,
        500
      );

      await vi.advanceTimersByTimeAsync(120);
      const res = await promise;
      expect(res?.source).toBe('WordSecond');
    } finally {
      vi.useRealTimers();
    }
  });

  it('trips the circuit breaker after 3 consecutive failures and cools down the provider', async () => {
    const flakyProvider = {
      name: 'FlakySource',
      fetch: vi.fn(async () => {
        throw new Error('Network error');
      }),
    };

    const controller = new AbortController();
    for (let i = 0; i < 3; i++) {
      await runSecondaryRace(
        [flakyProvider],
        { title: 'Test', artist: 'Artist' },
        180,
        controller.signal,
        50
      );
    }

    expect(flakyProvider.fetch).toHaveBeenCalledTimes(3);
    expect(isProviderCoolingDown('FlakySource')).toBe(true);

    // 4th attempt is skipped while cooling down
    await runSecondaryRace(
      [flakyProvider],
      { title: 'Test', artist: 'Artist' },
      180,
      controller.signal,
      50
    );
    expect(flakyProvider.fetch).toHaveBeenCalledTimes(3);
  });
});
