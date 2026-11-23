/**
 * Master Lyrics Provider Orchestrator
 * Features:
 * - Aggregates lyrics providers with comprehensive multi-provider fallback:
 *   1. Primary: LRCLIB (direct CORS-enabled synchronized LRC database)
 *   2. Secondary Fallback: BetterLyrics, Bini, Unison, LyricsPlus, SimpMusic, QQ Karaoke, Kugou, Musixmatch
 *   3. Plain-text fallback if no synchronized lyrics found anywhere
 * - Multi-candidate query generation (cleaned title + extracted artist, title-only, raw title)
 * - True multi-provider cascading fallback (if one provider fails, systematically tries next)
 * - Plausible duration validation with song-length scaling
 * - Per-request AbortController with 7s timeout
 * - IndexedDB / localStorage caching with bypass for refresh
 */

import { cleanTrackTitle, cleanArtistName, isPlausibleDuration } from '../lyrics/cleaner';
import { mergeSplitPhrases } from '../lyrics/parser';
import { buildCacheKey, getCachedLyrics, setCachedLyrics } from '../lyrics/cache';
import lrclibProvider from './lrclibProvider';
import appleMusicProvider from './appleMusicProvider';
import biniProvider from './biniProvider';
import lrcRedProvider from './lrcRedProvider';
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

const ALL_PROVIDERS = [
  lrclibProvider,
  betterLyricsProvider,
  biniProvider,
  unisonProvider,
  lyricsPlusProvider,
  simpMusicProvider,
  qqKaraokeProvider,
  kugouProvider,
  musixmatchProvider,
  appleMusicProvider,
  lrcRedProvider,
  spotifyLyricsProvider,
  lastWaveProvider,
];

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
 * Safely query a single provider with a query and signal
 */
async function queryProvider(provider, query, durationSec, signal) {
  if (!provider || signal?.aborted) return null;
  try {
    const res = await provider.fetch(query, signal);
    return validateLyricsResult(res, durationSec, query.title);
  } catch (_e) {
    return null;
  }
}

/**
 * Fetch lyrics for a track across registered providers with true multi-provider fallback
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

  // 2. Setup 7s timeout with user signal linkage
  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), 7000);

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
    const cleanArtist = cleanArtistName(rawArtist, rawTitle);

    // Build prioritized query variations
    const queries = [
      { title: cleanTitle, artist: cleanArtist, album: rawAlbum, duration: durationSec, isrc },
    ];

    // Candidate 2: Title-only (essential when singer vs composer or attribution differs)
    if (cleanArtist) {
      queries.push({ title: cleanTitle, artist: '', album: '', duration: durationSec, isrc });
    }

    // Candidate 3: Raw title with clean artist (if cleaned title differed)
    if (cleanTitle !== rawTitle) {
      queries.push({ title: rawTitle, artist: cleanArtist, album: rawAlbum, duration: durationSec, isrc });
    }

    // Candidate 4: Raw title with raw artist
    if (rawArtist && cleanArtist !== rawArtist) {
      queries.push({ title: rawTitle, artist: rawArtist, album: rawAlbum, duration: durationSec, isrc });
    }

    let candidateWordSynced = null;
    let candidateSynced = null;
    let candidatePlain = null;

    // A. Explicit user preferred provider request
    if (preferredProvider && preferredProvider !== 'auto') {
      const explicit = ALL_PROVIDERS.find((p) => p.name.toLowerCase() === preferredProvider.toLowerCase());
      if (explicit) {
        for (const query of queries) {
          if (signal.aborted) break;
          const valid = await queryProvider(explicit, query, durationSec, signal);
          if (valid) {
            if (valid.isWordSynced && valid.lines.length >= 3) {
              candidateWordSynced = valid;
              break;
            } else if (valid.isSynced && valid.lines.length >= 3) {
              candidateSynced = valid;
              break;
            } else if (!candidatePlain) {
              candidatePlain = valid;
            }
          }
        }
      }

      if (candidateWordSynced || candidateSynced) {
        const best = candidateWordSynced || candidateSynced;
        clearTimeout(timeoutId);
        if (options.signal) options.signal.removeEventListener('abort', onUserAbort);
        await setCachedLyrics(cacheKey, best);
        return best;
      }
    }

    // B. AUTO MODE (or Fallback if explicit provider lacked synced lyrics)
    // Step 1: Query Primary Provider (LRCLIB - Fastest, direct CORS, huge synced database)
    for (const query of queries) {
      if (signal.aborted || candidateWordSynced || candidateSynced) break;

      const valid = await queryProvider(lrclibProvider, query, durationSec, signal);
      if (valid) {
        if (valid.isWordSynced && valid.lines.length >= 3) {
          candidateWordSynced = valid;
          break;
        } else if (valid.isSynced && valid.lines.length >= 3) {
          candidateSynced = valid;
          break;
        } else if (!candidatePlain && (valid.plainLyrics || valid.isInstrumental)) {
          candidatePlain = valid;
        }
      }
    }

    // If LRCLIB found synced lyrics, return immediately!
    if (candidateWordSynced || candidateSynced) {
      const best = candidateWordSynced || candidateSynced;
      clearTimeout(timeoutId);
      if (options.signal) options.signal.removeEventListener('abort', onUserAbort);
      await setCachedLyrics(cacheKey, best);
      return best;
    }

    // Step 2: MULTI-PROVIDER FALLBACK
    // If LRCLIB did not find synced lyrics, systematically try the other providers!
    const secondaryProviders = [
      betterLyricsProvider,
      biniProvider,
      unisonProvider,
      lyricsPlusProvider,
      simpMusicProvider,
      qqKaraokeProvider,
      kugouProvider,
      musixmatchProvider,
      appleMusicProvider,
      lrcRedProvider,
    ];

    for (const query of queries.slice(0, 2)) {
      if (signal.aborted || candidateWordSynced || candidateSynced) break;

      const promises = secondaryProviders.map((p) => queryProvider(p, query, durationSec, signal));
      const results = await Promise.allSettled(promises);

      for (const settled of results) {
        if (settled.status === 'fulfilled' && settled.value) {
          const val = settled.value;
          if (val.isWordSynced && val.lines.length >= 3) {
            candidateWordSynced = val;
            break;
          } else if (val.isSynced && val.lines.length >= 3 && !candidateSynced) {
            candidateSynced = val;
          } else if (!candidatePlain && (val.plainLyrics || val.isInstrumental)) {
            candidatePlain = val;
          }
        }
      }

      if (candidateWordSynced || candidateSynced) break;
    }

    clearTimeout(timeoutId);
    if (options.signal) {
      options.signal.removeEventListener('abort', onUserAbort);
    }

    const finalResult = candidateWordSynced || candidateSynced || candidatePlain || null;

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
