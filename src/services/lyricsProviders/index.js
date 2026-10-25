/**
 * Master Lyrics Provider Orchestrator
 * Features:
 * - Aggregates all lyrics providers with intelligent tiered selection:
 *   1. Syllable/Word-timed providers (Apple Music, Syllable-Sync Bini, lrc.red)
 *   2. Guaranteed LRCLIB fallback if specialized providers fail or lack synced lyrics
 *   3. Community mirrors and international providers (LyricsPlus, Unison, BetterLyrics, QQ, Kugou, Musixmatch)
 *   4. Plain-text fallback only when no synchronized lyrics are found anywhere
 * - Clean title first, raw title retry
 * - Plausible duration validation (rejects wrong song matches)
 * - Per-request AbortController with 8s timeout
 * - IndexedDB / localStorage caching with bypass for refresh
 */

import { cleanTrackTitle, cleanArtistName, isPlausibleDuration } from '../lyrics/cleaner';
import { mergeSplitPhrases } from '../lyrics/parser';
import { buildCacheKey, getCachedLyrics, setCachedLyrics } from '../lyrics/cache';
import appleMusicProvider from './appleMusicProvider';
import biniProvider from './biniProvider';
import lrcRedProvider from './lrcRedProvider';
import lrclibProvider from './lrclibProvider';
import lyricsPlusProvider from './lyricsPlusProvider';
import unisonProvider from './unisonProvider';
import betterLyricsProvider from './betterLyricsProvider';
import qqKaraokeProvider from './qqKaraokeProvider';
import kugouProvider from './kugouProvider';
import simpMusicProvider from './simpMusicProvider';
import musixmatchProvider from './musixmatchProvider';
import spotifyLyricsProvider from './spotifyLyricsProvider';
import lastWaveProvider from './lastWaveProvider';

export const AVAILABLE_PROVIDERS = [
  { id: 'auto', name: 'Auto (Best Quality - Syllable/Word Timing)' },
  { id: 'Apple Music', name: 'Apple Music (Paxsenix Syllable)' },
  { id: 'Syllable-Sync (Bini)', name: 'Syllable-Sync (Bini / lrc.red)' },
  { id: 'LRCLIB', name: 'LRCLIB (Synced LRC)' },
  { id: 'lrc.red', name: 'lrc.red (ISRC Timing)' },
  { id: 'LyricsPlus', name: 'LyricsPlus (Mirrors)' },
  { id: 'Unison', name: 'Unison (Community)' },
  { id: 'BetterLyrics', name: 'BetterLyrics (TTML)' },
  { id: 'QQ Karaoke', name: 'QQ Karaoke (Portato)' },
  { id: 'Kugou', name: 'Kugou (KRC)' },
  { id: 'Musixmatch', name: 'Musixmatch (Catalog)' },
  { id: 'Spotify', name: 'Spotify (Color Lyrics)' },
  { id: 'SimpMusic', name: 'SimpMusic (Video-Match)' },
];

const ALL_PROVIDERS = [
  appleMusicProvider,
  biniProvider,
  lrcRedProvider,
  lrclibProvider,
  lyricsPlusProvider,
  unisonProvider,
  betterLyricsProvider,
  qqKaraokeProvider,
  kugouProvider,
  simpMusicProvider,
  musixmatchProvider,
  spotifyLyricsProvider,
  lastWaveProvider,
];

/**
 * Validates and merges a lyrics result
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
 * Fetch lyrics for a track across all registered providers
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
  const cacheKey = preferredProvider && preferredProvider !== 'auto' ? `${baseKey}_${preferredProvider}` : baseKey;

  // 1. Check cache (unless refresh requested)
  if (!options.bypassCache) {
    const cached = await getCachedLyrics(cacheKey);
    if (cached) {
      return cached;
    }
  }

  // 2. Setup 8s timeout with user signal linkage
  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), 8000);

  const onUserAbort = () => timeoutController.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(timeoutId);
      return null;
    }
    options.signal.addEventListener('abort', onUserAbort, { once: true });
  }

  const signal = timeoutController.signal;

  try {
    const cleanTitle = cleanTrackTitle(rawTitle);
    const cleanArtist = cleanArtistName(rawArtist);

    // Queries to attempt: cleaned version first, then raw version
    const queries = [
      { title: cleanTitle, artist: cleanArtist, album: rawAlbum, duration: durationSec, isrc },
    ];
    if (cleanTitle !== rawTitle || cleanArtist !== rawArtist) {
      queries.push({ title: rawTitle, artist: rawArtist, album: rawAlbum, duration: durationSec, isrc });
    }

    let candidateSynced = null;
    let candidatePlain = null;

    // A. Explicit user preferred provider request
    if (preferredProvider && preferredProvider !== 'auto') {
      const explicit = ALL_PROVIDERS.find((p) => p.name.toLowerCase() === preferredProvider.toLowerCase());
      if (explicit) {
        for (const query of queries) {
          if (signal.aborted) break;
          try {
            const res = await explicit.fetch(query, signal);
            const valid = validateLyricsResult(res, durationSec, query.title);
            if (valid) {
              if (valid.isSynced && valid.lines.length >= 3) {
                candidateSynced = valid;
                break;
              } else if (!candidatePlain) {
                candidatePlain = valid;
              }
            }
          } catch {
            // Ignore error
          }
        }
      }

      // If explicit provider returned synced lyrics, return it immediately
      if (candidateSynced) {
        clearTimeout(timeoutId);
        if (options.signal) options.signal.removeEventListener('abort', onUserAbort);
        await setCachedLyrics(cacheKey, candidateSynced);
        return candidateSynced;
      }

      // If explicit provider didn't find good synced lyrics, seamlessly fall back to LRCLIB!
      console.info(`[Lyrics] Preferred provider "${preferredProvider}" had no synced lyrics. Falling back to LRCLIB...`);
      for (const query of queries) {
        if (signal.aborted) break;
        try {
          const lrcRes = await lrclibProvider.fetch(query, signal);
          const validLrc = validateLyricsResult(lrcRes, durationSec, query.title);
          if (validLrc && validLrc.isSynced && validLrc.lines.length >= 3) {
            clearTimeout(timeoutId);
            if (options.signal) options.signal.removeEventListener('abort', onUserAbort);
            await setCachedLyrics(cacheKey, validLrc);
            return validLrc;
          }
        } catch {
          // Ignore error
        }
      }

      if (candidatePlain) {
        clearTimeout(timeoutId);
        if (options.signal) options.signal.removeEventListener('abort', onUserAbort);
        await setCachedLyrics(cacheKey, candidatePlain);
        return candidatePlain;
      }
    }

    // B. Auto Mode: Prioritized Tiered Selection
    // Tier 1: Syllable / Word-synced (Apple Music, Syllable-Sync Bini, lrc.red)
    const tier1Providers = [appleMusicProvider, biniProvider, lrcRedProvider];
    for (const query of queries) {
      if (signal.aborted || candidateSynced) break;
      for (const provider of tier1Providers) {
        if (signal.aborted) break;
        try {
          const res = await provider.fetch(query, signal);
          const valid = validateLyricsResult(res, durationSec, query.title);
          if (valid) {
            if (valid.isSynced && valid.lines.length >= 3) {
              candidateSynced = valid;
              break;
            } else if (!candidatePlain && (valid.plainLyrics || valid.isInstrumental)) {
              candidatePlain = valid;
            }
          }
        } catch {
          // Ignore
        }
      }
    }

    // Tier 2: LRCLIB (Direct high-coverage synchronized fallback)
    if (!candidateSynced && !signal.aborted) {
      for (const query of queries) {
        if (signal.aborted || candidateSynced) break;
        try {
          const res = await lrclibProvider.fetch(query, signal);
          const valid = validateLyricsResult(res, durationSec, query.title);
          if (valid) {
            if (valid.isSynced && valid.lines.length >= 3) {
              candidateSynced = valid;
              break;
            } else if (!candidatePlain && (valid.plainLyrics || valid.isInstrumental)) {
              candidatePlain = valid;
            }
          }
        } catch {
          // Ignore
        }
      }
    }

    // Tier 3: Secondary community synced providers (LyricsPlus, Unison, BetterLyrics, QQ, Kugou, Musixmatch)
    if (!candidateSynced && !signal.aborted) {
      const tier3Providers = [
        lyricsPlusProvider,
        unisonProvider,
        betterLyricsProvider,
        qqKaraokeProvider,
        kugouProvider,
        simpMusicProvider,
        musixmatchProvider,
        spotifyLyricsProvider,
        lastWaveProvider,
      ];
      for (const query of queries) {
        if (signal.aborted || candidateSynced) break;
        for (const provider of tier3Providers) {
          if (signal.aborted) break;
          try {
            const res = await provider.fetch(query, signal);
            const valid = validateLyricsResult(res, durationSec, query.title);
            if (valid) {
              if (valid.isSynced && valid.lines.length >= 3) {
                candidateSynced = valid;
                break;
              } else if (!candidatePlain && (valid.plainLyrics || valid.isInstrumental)) {
                candidatePlain = valid;
              }
            }
          } catch {
            // Ignore
          }
        }
      }
    }

    clearTimeout(timeoutId);
    if (options.signal) {
      options.signal.removeEventListener('abort', onUserAbort);
    }

    const finalResult = candidateSynced || candidatePlain || null;

    if (finalResult) {
      await setCachedLyrics(cacheKey, finalResult);
    }

    return finalResult;
  } catch (_err) {
    clearTimeout(timeoutId);
    return null;
  }
}

export default {
  fetchLyricsForTrack,
  AVAILABLE_PROVIDERS,
  PROVIDERS: ALL_PROVIDERS,
};
