/**
 * LRCLIB Lyrics Provider
 * Open synced lyrics database (https://lrclib.net)
 * Interface: fetch(query, signal) => Promise<LyricsSuccess | null>
 */

import { parseLrc } from '../lyrics/parser';
import { isPlausibleDuration } from '../lyrics/cleaner';

const BASE_URL = import.meta.env.VITE_LYRICS_PROXY_URL
  ? `${import.meta.env.VITE_LYRICS_PROXY_URL}/lrclib`
  : 'https://lrclib.net/api';

/**
 * Fetch lyrics from LRCLIB with progressive param relaxing and candidate fallback
 */
export async function fetchLrclib(query, signal) {
  const { title, artist, album, duration } = query;
  if (!title || !title.trim()) return null;

  const cleanTitle = title.trim();
  const cleanArtist = (artist || '').trim();
  const durSec = Math.round(Number(duration) || 0);

  // /api/get strictly requires both track_name AND artist_name.
  if (cleanArtist) {
    // Attempt 1: Full params (title, artist, album, duration)
    let result = await callGetEndpoint(
      { track_name: cleanTitle, artist_name: cleanArtist, album_name: album, duration: durSec },
      signal
    );
    if (result && validateCandidate(result, durSec)) return result;

    // Attempt 2: Relax album (title, artist, duration)
    if (album) {
      result = await callGetEndpoint(
        { track_name: cleanTitle, artist_name: cleanArtist, duration: durSec },
        signal
      );
      if (result && validateCandidate(result, durSec)) return result;
    }

    // Attempt 3: Relax duration (title, artist)
    if (durSec > 0) {
      result = await callGetEndpoint(
        { track_name: cleanTitle, artist_name: cleanArtist },
        signal
      );
      if (result && validateCandidate(result, durSec)) return result;
    }
  }

  // Attempt 4: Search fallback (/api/search supports multi-candidate iteration)
  const searchQuery = cleanArtist ? `${cleanTitle} ${cleanArtist}`.trim() : cleanTitle;
  const searchResult = await callSearchEndpoint(searchQuery, signal, durSec);
  if (searchResult) return searchResult;

  // Attempt 5: Title-only search fallback if cleanArtist was specified but didn't match
  if (cleanArtist && cleanArtist !== cleanTitle) {
    const titleOnlyResult = await callSearchEndpoint(cleanTitle, signal, durSec);
    if (titleOnlyResult) return titleOnlyResult;
  }

  return null;
}

function validateCandidate(result, durSec) {
  if (!result) return false;
  if (result.isSynced && result.lines?.length >= 3) {
    return isPlausibleDuration(result.lines, durSec);
  }
  return Boolean(result.plainLyrics || result.isInstrumental);
}

async function callGetEndpoint(params, signal) {
  if (!params.track_name || !params.artist_name) {
    return null;
  }

  try {
    const searchParams = new URLSearchParams();
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && val !== null && val !== '') {
        searchParams.append(key, String(val));
      }
    }

    const res = await fetch(`${BASE_URL}/get?${searchParams.toString()}`, {
      signal,
      headers: { 'Accept': 'application/json' },
    });

    if (!res.ok) return null;

    const data = await res.json();
    return formatResponse(data);
  } catch (_e) {
    return null;
  }
}

async function callSearchEndpoint(query, signal, duration) {
  if (!query || !query.trim()) return null;

  try {
    const res = await fetch(`${BASE_URL}/search?q=${encodeURIComponent(query.trim())}`, {
      signal,
      headers: { 'Accept': 'application/json' },
    });

    if (!res.ok) return null;

    const items = await res.json();
    if (!Array.isArray(items) || items.length === 0) return null;

    // Sort items by duration proximity to target duration if duration is available
    const sorted = [...items].sort((a, b) => {
      // Prioritize synced items
      if (a.syncedLyrics && !b.syncedLyrics) return -1;
      if (!a.syncedLyrics && b.syncedLyrics) return 1;

      if (duration && duration > 0) {
        const diffA = Math.abs((Number(a.duration) || 0) - duration);
        const diffB = Math.abs((Number(b.duration) || 0) - duration);
        return diffA - diffB;
      }
      return 0;
    });

    let plainFallback = null;

    // Iterate through all candidates so we never discard valid matches
    for (const item of sorted) {
      const formatted = formatResponse(item);
      if (!formatted) continue;

      if (formatted.isSynced && formatted.lines?.length >= 3) {
        if (isPlausibleDuration(formatted.lines, duration)) {
          return formatted;
        }
      } else if (!plainFallback && (formatted.plainLyrics || formatted.isInstrumental)) {
        plainFallback = formatted;
      }
    }

    // If no synced candidate passed duration check, return plain lyrics fallback
    return plainFallback;
  } catch (_e) {
    return null;
  }
}

function formatResponse(data) {
  if (!data) return null;

  const rawSynced = data.syncedLyrics;
  const rawPlain = data.plainLyrics;
  const isInstrumental = Boolean(data.instrumental);

  if (isInstrumental) {
    return {
      lines: [],
      isSynced: false,
      isWordSynced: false,
      plainLyrics: '',
      isInstrumental: true,
      source: 'LRCLIB',
    };
  }

  if (rawSynced) {
    const parsed = parseLrc(rawSynced);
    return {
      lines: parsed.lines,
      isSynced: parsed.isSynced,
      isWordSynced: parsed.isWordSynced,
      plainLyrics: rawPlain || '',
      isInstrumental: parsed.isInstrumental,
      source: 'LRCLIB',
    };
  }

  if (rawPlain) {
    return {
      lines: [],
      isSynced: false,
      isWordSynced: false,
      plainLyrics: rawPlain,
      isInstrumental: false,
      source: 'LRCLIB',
    };
  }

  return null;
}

export default {
  name: 'LRCLIB',
  fetch: fetchLrclib,
};
