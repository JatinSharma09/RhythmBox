/**
 * Master Lyrics Provider Orchestrator
 * Features:
 * - Tiered lookup with dedicated timeout budgets:
 *   1. Primary: LRCLIB (3.5s budget, deduplicated queries)
 *   2. Secondary Fallback: Dynamically imported providers run via an early-resolve race (4.5s budget)
 *      - Resolves immediately on first valid `isWordSynced` result, aborting remaining fetches
 *      - Resolves after a 500ms grace window on first valid line-synced result
 * - Session circuit breaker: 3 consecutive failures/timeouts cool down a provider for 5 minutes
 * - Negative caching (10 min TTL, bypassed on refresh)
 * - Schema-versioned IndexedDB / localStorage caching
 * - Plausible duration validation with song-length scaling
 */

import {
  cleanTrackTitle,
  cleanArtistName,
  getPrimaryArtistToken,
  isPlausibleDuration,
} from '../lyrics/cleaner';
import { mergeSplitPhrases } from '../lyrics/parser';
import {
  buildCacheKey,
  getCachedLyrics,
  setCachedLyrics,
  isNegativelyCached,
  setNegativeCache,
  clearNegativeCache,
} from '../lyrics/cache';
import lrclibProvider from './lrclibProvider';

const PRIMARY_TIMEOUT_MS = 3500;
const SECONDARY_TIMEOUT_MS = 4500;
const TOTAL_TIMEOUT_MS = 8500;
const LINE_SYNCED_GRACE_MS = 500;
const CIRCUIT_BREAKER_THRESHOLD = 3;
const CIRCUIT_BREAKER_COOLDOWN_MS = 5 * 60 * 1000;

export const AVAILABLE_PROVIDERS = [
  { id: 'auto', name: 'Auto (Best Quality - Synced Timing)' },
  { id: 'LRCLIB', name: 'LRCLIB (Synced LRC)' },
  { id: 'BetterLyrics', name: 'BetterLyrics (TTML)' },
  { id: 'Syllable-Sync (Bini)', name: 'Syllable-Sync (Bini / lrc.red)' },
  { id: 'Unison', name: 'Unison (Community)' },
  { id: 'LyricsPlus', name: 'LyricsPlus (Mirrors)' },
  { id: 'Apple Music', name: 'Apple Music (Paxsenix Syllable)' },
  { id: 'QQ Karaoke', name: 'QQ Karaoke (Portato)' },
  { id: 'Kugou', name: 'Kugou (KRC)' },
  { id: 'Musixmatch', name: 'Musixmatch (Catalog)' },
  { id: 'SimpMusic', name: 'SimpMusic (Video-Match)' },
  { id: 'lrc.red', name: 'lrc.red (ISRC Timing)' },
  { id: 'Spotify', name: 'Spotify (Color Lyrics)' },
];

// Lazy-loaded secondary providers split cleanly out of the initial lyrics chunk
const SECONDARY_PROVIDER_LOADERS = [
  { name: 'BetterLyrics', load: () => import('./betterLyricsProvider') },
  { name: 'Syllable-Sync (Bini)', load: () => import('./biniProvider') },
  { name: 'Unison', load: () => import('./unisonProvider') },
  { name: 'LyricsPlus', load: () => import('./lyricsPlusProvider') },
  { name: 'SimpMusic', load: () => import('./simpMusicProvider') },
  { name: 'QQ Karaoke', load: () => import('./qqKaraokeProvider') },
  { name: 'Kugou', load: () => import('./kugouProvider') },
  { name: 'Musixmatch', load: () => import('./musixmatchProvider') },
  { name: 'Apple Music', load: () => import('./appleMusicProvider') },
  { name: 'lrc.red', load: () => import('./lrcRedProvider') },
];

const EXTRA_PROVIDER_LOADERS = [
  { name: 'Spotify', load: () => import('./spotifyLyricsProvider') },
  { name: 'LastWave', load: () => import('./lastWaveProvider') },
];

const ALL_PROVIDER_LOADERS = [...SECONDARY_PROVIDER_LOADERS, ...EXTRA_PROVIDER_LOADERS];

// Session circuit breaker state keyed by provider name
const circuitState = new Map();

export function isProviderCoolingDown(providerName, now = Date.now()) {
  const state = circuitState.get(providerName);
  if (!state) return false;
  if (state.cooldownUntil > now) return true;
  if (state.cooldownUntil > 0) {
    circuitState.delete(providerName);
  }
  return false;
}

function recordProviderFailure(providerName) {
  if (!providerName) return;
  const now = Date.now();
  const state = circuitState.get(providerName) || { failures: 0, cooldownUntil: 0 };
  const failures = state.failures + 1;
  circuitState.set(providerName, {
    failures,
    cooldownUntil: failures >= CIRCUIT_BREAKER_THRESHOLD ? now + CIRCUIT_BREAKER_COOLDOWN_MS : 0,
  });
}

function recordProviderSuccess(providerName) {
  if (!providerName) return;
  circuitState.delete(providerName);
}

export function resetCircuitBreaker() {
  circuitState.clear();
}

function createScopedController(parentSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;

  const timer = timeoutMs > 0
    ? setTimeout(() => {
        timedOut = true;
        controller.abort('timeout');
      }, timeoutMs)
    : null;

  const onParentAbort = () => {
    controller.abort(parentSignal?.reason || 'caller');
  };

  if (parentSignal) {
    if (parentSignal.aborted) {
      onParentAbort();
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    abort: (reason) => controller.abort(reason),
    didTimeout: () => timedOut,
    cleanup: () => {
      if (timer) clearTimeout(timer);
      if (parentSignal) {
        parentSignal.removeEventListener('abort', onParentAbort);
      }
    },
  };
}

/**
 * Validates and normalizes a lyrics result
 */
function validateLyricsResult(res, durationSec, title) {
  if (!res) return null;
  if (res.lines && res.lines.length > 0) {
    if (!isPlausibleDuration(res.lines, durationSec)) {
      console.warn(`[${res.source}] Rejected match: implausible duration for "${title}"`);
      return null;
    }
    res.lines = mergeSplitPhrases(res.lines);
    return res;
  }
  if (res.isInstrumental || (res.plainLyrics && res.plainLyrics.trim().length > 0)) {
    return res;
  }
  return null;
}

/**
 * Safely query a single provider with circuit breaker accounting
 */
async function queryProvider(provider, query, durationSec, signal, timeoutSignal = signal) {
  const providerName = provider?.name || '';
  if (!provider || signal?.aborted || isProviderCoolingDown(providerName)) return null;

  try {
    const res = await provider.fetch(query, signal);
    if (timeoutSignal?.aborted && timeoutSignal.reason === 'timeout') {
      recordProviderFailure(providerName);
      return null;
    }
    recordProviderSuccess(providerName);
    return validateLyricsResult(res, durationSec, query.title);
  } catch {
    // Do not penalize circuit breaker when cancelled by caller or early-resolve winner
    const abortedByWinnerOrCaller =
      signal?.aborted && signal.reason !== 'timeout';
    if (!abortedByWinnerOrCaller || (timeoutSignal?.aborted && timeoutSignal.reason === 'timeout')) {
      recordProviderFailure(providerName);
    }
    return null;
  }
}

async function loadProviderModule(loaderEntry) {
  try {
    const mod = await loaderEntry.load();
    return mod?.default || null;
  } catch {
    return null;
  }
}

function buildQueryVariations(rawTitle, rawArtist, rawAlbum, durationSec, isrc) {
  const cleanTitle = cleanTrackTitle(rawTitle, rawArtist);
  const cleanArtist = cleanArtistName(rawArtist, rawTitle);
  const primaryToken = getPrimaryArtistToken(cleanArtist);

  const candidates = [
    { title: cleanTitle, artist: cleanArtist, album: rawAlbum, duration: durationSec, isrc },
  ];

  // If duo name was preserved (e.g., "Vishal & Shekhar"), add first-token fallback
  if (primaryToken && primaryToken.toLowerCase() !== cleanArtist.toLowerCase()) {
    candidates.push({ title: cleanTitle, artist: primaryToken, album: rawAlbum, duration: durationSec, isrc });
  }

  // Title-only fallback (essential when singer vs composer attribution differs)
  if (cleanArtist) {
    candidates.push({ title: cleanTitle, artist: '', album: '', duration: durationSec, isrc });
  }

  // Raw title fallback if cleaner altered it
  if (cleanTitle !== rawTitle) {
    candidates.push({ title: rawTitle, artist: cleanArtist, album: rawAlbum, duration: durationSec, isrc });
  }

  // Raw title + raw artist fallback
  if (rawArtist && cleanArtist !== rawArtist) {
    candidates.push({ title: rawTitle, artist: rawArtist, album: rawAlbum, duration: durationSec, isrc });
  }

  // Deduplicate identical query keys
  const seen = new Set();
  return candidates.filter((q) => {
    const key = `${q.title.toLowerCase()}|${(q.artist || '').toLowerCase()}|${(q.album || '').toLowerCase()}`;
    if (!q.title.trim() || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Tiered early-resolve race across secondary providers:
 * - Resolves immediately on first valid `isWordSynced` result, aborting remaining fetches
 * - Starts a short grace timer (~500ms) on first valid line-synced result
 */
export async function runSecondaryRace(
  providers,
  query,
  durationSec,
  tierSignal,
  graceMs = LINE_SYNCED_GRACE_MS
) {
  const activeProviders = providers.filter((p) => p && !isProviderCoolingDown(p.name));
  if (activeProviders.length === 0 || tierSignal?.aborted) return null;

  const raceController = new AbortController();
  const onTierAbort = () => raceController.abort(tierSignal?.reason || 'timeout');
  if (tierSignal) {
    tierSignal.addEventListener('abort', onTierAbort, { once: true });
  }

  return new Promise((resolve) => {
    let settled = false;
    let remaining = activeProviders.length;
    let graceTimer = null;
    let bestWordSynced = null;
    let bestSynced = null;
    let bestPlain = null;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (graceTimer) clearTimeout(graceTimer);
      if (tierSignal) tierSignal.removeEventListener('abort', onTierAbort);
      if (!raceController.signal.aborted) {
        raceController.abort('winner');
      }
      resolve(result);
    };

    const maybeFinishFromGrace = () => {
      if (!settled && (bestWordSynced || bestSynced)) {
        finish(bestWordSynced || bestSynced);
      }
    };

    for (const provider of activeProviders) {
      queryProvider(provider, query, durationSec, raceController.signal, tierSignal)
        .then((val) => {
          if (settled) return;
          if (val) {
            if (val.isWordSynced && val.lines?.length >= 3) {
              bestWordSynced = val;
              finish(bestWordSynced);
              return;
            }
            if (val.isSynced && val.lines?.length >= 3 && !bestSynced) {
              bestSynced = val;
              if (!graceTimer) {
                graceTimer = setTimeout(maybeFinishFromGrace, graceMs);
              }
            } else if (!bestPlain && (val.plainLyrics || val.isInstrumental)) {
              bestPlain = val;
            }
          }
        })
        .finally(() => {
          remaining -= 1;
          if (!settled && remaining <= 0) {
            finish(bestWordSynced || bestSynced || bestPlain || null);
          }
        });
    }
  });
}

/**
 * Fetch lyrics for a track across registered providers with tiered timeouts & early-resolve race
 * @param {Object} track - { title, name, artist, album, duration, isrc }
 * @param {Object} options - { bypassCache: boolean, signal: AbortSignal, preferredProvider: string }
 */
export async function fetchLyricsForTrack(track, options = {}) {
  if (!track) return null;

  const rawTitle = track.title || track.name || '';
  const rawArtist = track.artist || track.artists?.primary?.[0]?.name || '';
  const rawAlbum = (typeof track.album === 'object' ? track.album?.name : track.album) || '';
  const durationSec = Math.round(Number(track.duration) || 0);
  const isrc = track.isrc || track.recordingCode || null;
  const preferredProvider = options.preferredProvider || 'auto';

  if (!rawTitle) return null;

  const baseKey = buildCacheKey(rawArtist, rawTitle, rawAlbum, durationSec);
  const cacheKey =
    preferredProvider && preferredProvider !== 'auto' ? `${baseKey}_${preferredProvider}` : baseKey;

  // 1. Positive & negative cache checks (bypassed on explicit refresh)
  if (!options.bypassCache) {
    const cached = await getCachedLyrics(cacheKey);
    if (cached) return cached;
    if (isNegativelyCached(cacheKey)) return null;
  } else {
    clearNegativeCache(cacheKey);
  }

  if (options.signal?.aborted) return null;

  const startedAt = Date.now();
  const overallScope = createScopedController(options.signal, TOTAL_TIMEOUT_MS);

  try {
    const queries = buildQueryVariations(rawTitle, rawArtist, rawAlbum, durationSec, isrc);

    let candidateWordSynced = null;
    let candidateSynced = null;
    let candidatePlain = null;

    // A. Explicit user preferred provider request
    if (preferredProvider && preferredProvider !== 'auto') {
      let explicit =
        preferredProvider.toLowerCase() === lrclibProvider.name.toLowerCase()
          ? lrclibProvider
          : null;

      if (!explicit) {
        const loader = ALL_PROVIDER_LOADERS.find(
          (entry) => entry.name.toLowerCase() === preferredProvider.toLowerCase()
        );
        if (loader) {
          explicit = await loadProviderModule(loader);
        }
      }

      if (explicit) {
        const explicitScope = createScopedController(overallScope.signal, PRIMARY_TIMEOUT_MS);
        try {
          for (const query of queries.slice(0, 2)) {
            if (explicitScope.signal.aborted) break;
            const valid = await queryProvider(
              explicit,
              query,
              durationSec,
              explicitScope.signal,
              explicitScope.signal
            );
            if (valid) {
              if (valid.isWordSynced && valid.lines?.length >= 3) {
                candidateWordSynced = valid;
                break;
              }
              if (valid.isSynced && valid.lines?.length >= 3) {
                candidateSynced = valid;
                break;
              }
              if (!candidatePlain) {
                candidatePlain = valid;
              }
            }
          }
        } finally {
          explicitScope.cleanup();
        }
      }

      if (candidateWordSynced || candidateSynced) {
        const best = candidateWordSynced || candidateSynced;
        await setCachedLyrics(cacheKey, best);
        return best;
      }
    }

    // B. Primary Provider (LRCLIB) with dedicated 3.5s budget
    // Deduplicate against lrclibProvider internal fallbacks by capping primary iterations to 2 queries
    if (!overallScope.signal.aborted && !isProviderCoolingDown(lrclibProvider.name)) {
      const primaryScope = createScopedController(overallScope.signal, PRIMARY_TIMEOUT_MS);
      try {
        for (const query of queries.slice(0, 2)) {
          if (primaryScope.signal.aborted || candidateWordSynced || candidateSynced) break;
          const valid = await queryProvider(
            lrclibProvider,
            query,
            durationSec,
            primaryScope.signal,
            primaryScope.signal
          );
          if (valid) {
            if (valid.isWordSynced && valid.lines?.length >= 3) {
              candidateWordSynced = valid;
              break;
            }
            if (valid.isSynced && valid.lines?.length >= 3) {
              candidateSynced = valid;
              break;
            }
            if (!candidatePlain && (valid.plainLyrics || valid.isInstrumental)) {
              candidatePlain = valid;
            }
          }
        }
      } finally {
        primaryScope.cleanup();
      }
    }

    if (candidateWordSynced || candidateSynced) {
      const best = candidateWordSynced || candidateSynced;
      await setCachedLyrics(cacheKey, best);
      return best;
    }

    // C. Secondary Providers (dynamically imported, dedicated 4.5s budget, early-resolve race)
    const remainingBudget = Math.max(0, TOTAL_TIMEOUT_MS - (Date.now() - startedAt));
    if (!overallScope.signal.aborted && remainingBudget > 100) {
      const secondaryTimeout = Math.min(SECONDARY_TIMEOUT_MS, remainingBudget);
      const secondaryLoaders = SECONDARY_PROVIDER_LOADERS.filter(
        (entry) => !isProviderCoolingDown(entry.name)
      );
      const loadedProviders = (
        await Promise.all(secondaryLoaders.map(loadProviderModule))
      ).filter(Boolean);

      const secondaryScope = createScopedController(overallScope.signal, secondaryTimeout);
      try {
        for (const query of queries.slice(0, 2)) {
          if (secondaryScope.signal.aborted || candidateWordSynced || candidateSynced) break;
          const winner = await runSecondaryRace(
            loadedProviders,
            query,
            durationSec,
            secondaryScope.signal,
            LINE_SYNCED_GRACE_MS
          );
          if (winner) {
            if (winner.isWordSynced && winner.lines?.length >= 3) {
              candidateWordSynced = winner;
              break;
            }
            if (winner.isSynced && winner.lines?.length >= 3 && !candidateSynced) {
              candidateSynced = winner;
              break;
            }
            if (!candidatePlain && (winner.plainLyrics || winner.isInstrumental)) {
              candidatePlain = winner;
            }
          }
        }
      } finally {
        secondaryScope.cleanup();
      }
    }

    const finalResult = candidateWordSynced || candidateSynced || candidatePlain || null;

    if (finalResult) {
      await setCachedLyrics(cacheKey, finalResult);
    } else if (!options.signal?.aborted) {
      setNegativeCache(cacheKey);
    }

    return finalResult;
  } catch {
    return null;
  } finally {
    overallScope.cleanup();
  }
}

export default {
  fetchLyricsForTrack,
  AVAILABLE_PROVIDERS,
  runSecondaryRace,
  resetCircuitBreaker,
  isProviderCoolingDown,
};
