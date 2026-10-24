/**
 * Master Lyrics Provider Orchestrator
 * Features:
 * - Aggregates all lyrics providers:
 *   1. Apple Music (Paxsenix + iTunes search, syllable-timed TTML)
 *   2. Syllable-Sync Bini (lyrics-api.binimum.org, word-synced)
 *   3. lrc.red (ISRC lookup)
 *   4. LRCLIB (lrclib.net with query relaxation)
 *   5. LyricsPlus (community mirrors)
 *   6. Unison (unison.boidu.dev)
 *   7. BetterLyrics (lyrics-api.boidu.dev)
 *   8. QQ Karaoke (lyrics-api.boidu.dev/qq/getLyrics)
 *   9. Kugou (lyrics.kugou.com)
 *   10. SimpMusic (api-lyrics.simpmusic.org/v1/)
 *   11. Musixmatch (apic.musixmatch.com)
 *   12. Spotify (spclient.wg.spotify.com, requires connected token)
 *   13. LastWave (via build secrets LASTWAVE_LYRICS_URL & LASTWAVE_LYRICS_TOKEN)
 * - Clean title first, raw title retry
 * - Plausible duration validation (rejects wrong song matches)
 * - Per-request AbortController with 8s timeout
 * - IndexedDB / localStorage caching with bypass for refresh
 * - Documented extension point for VITE_LYRICS_PROXY_URL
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

const PROVIDERS = [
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
 * Fetch lyrics for a track across all registered providers
 * @param {Object} track - { title, name, artist, album, duration, isrc }
 * @param {Object} options - { bypassCache: boolean, signal: AbortSignal }
 */
export async function fetchLyricsForTrack(track, options = {}) {
  if (!track) return null;

  const rawTitle = track.title || track.name || '';
  const rawArtist = track.artist || track.artists?.primary?.[0]?.name || '';
  const rawAlbum = (typeof track.album === 'object' ? track.album?.name : track.album) || '';
  const durationSec = Math.round(Number(track.duration) || 0);
  const isrc = track.isrc || track.recordingCode || null;

  if (!rawTitle) return null;

  const cacheKey = buildCacheKey(rawArtist, rawTitle, rawAlbum, durationSec);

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

    let successfulResult = null;

    for (const query of queries) {
      if (signal.aborted) break;

      for (const provider of PROVIDERS) {
        if (signal.aborted) break;

        try {
          const res = await provider.fetch(query, signal);
          if (res && ((res.lines && res.lines.length > 0) || res.plainLyrics || res.isInstrumental)) {
            // Validate plausible duration
            if (res.lines && res.lines.length > 0) {
              const plausible = isPlausibleDuration(res.lines, durationSec);
              if (!plausible) {
                console.warn(`[${provider.name}] Rejected match: implausible duration for "${query.title}"`);
                continue;
              }
              // Merge split phrases
              res.lines = mergeSplitPhrases(res.lines);
            }

            successfulResult = res;
            break;
          }
        } catch {
          // Never throw from provider pipeline
        }
      }

      if (successfulResult) break;
    }

    clearTimeout(timeoutId);
    if (options.signal) {
      options.signal.removeEventListener('abort', onUserAbort);
    }

    // Cache successful result
    if (successfulResult) {
      await setCachedLyrics(cacheKey, successfulResult);
    }

    return successfulResult;
  } catch (_err) {
    clearTimeout(timeoutId);
    return null;
  }
}

export default {
  fetchLyricsForTrack,
  PROVIDERS,
};
