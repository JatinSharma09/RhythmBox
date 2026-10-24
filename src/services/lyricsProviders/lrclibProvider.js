/**
 * LRCLIB Lyrics Provider
 * Open synced lyrics database (https://lrclib.net)
 * Interface: fetch(query, signal) => Promise<LyricsSuccess | null>
 */

import { parseLrc } from '../lyrics/parser';

const BASE_URL = import.meta.env.VITE_LYRICS_PROXY_URL
  ? `${import.meta.env.VITE_LYRICS_PROXY_URL}/lrclib`
  : 'https://lrclib.net/api';

/**
 * Fetch lyrics from LRCLIB with progressive param relaxing
 */
export async function fetchLrclib(query, signal) {
  const { title, artist, album, duration } = query;
  if (!title) return null;

  const durSec = Math.round(Number(duration) || 0);

  // Attempt 1: Full params (title, artist, album, duration)
  let result = await callGetEndpoint({ track_name: title, artist_name: artist, album_name: album, duration: durSec }, signal);
  if (result) return result;

  // Attempt 2: Relax album (title, artist, duration)
  if (album) {
    result = await callGetEndpoint({ track_name: title, artist_name: artist, duration: durSec }, signal);
    if (result) return result;
  }

  // Attempt 3: Relax duration (title, artist)
  if (durSec > 0) {
    result = await callGetEndpoint({ track_name: title, artist_name: artist }, signal);
    if (result) return result;
  }

  // Attempt 4: Search fallback
  result = await callSearchEndpoint(`${title} ${artist}`.trim(), signal);
  return result;
}

async function callGetEndpoint(params, signal) {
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

async function callSearchEndpoint(query, signal) {
  try {
    const res = await fetch(`${BASE_URL}/search?q=${encodeURIComponent(query)}`, {
      signal,
      headers: { 'Accept': 'application/json' },
    });

    if (!res.ok) return null;

    const items = await res.json();
    if (!Array.isArray(items) || items.length === 0) return null;

    // Prefer synced over plain
    const best = items.find((item) => item.syncedLyrics) || items[0];
    return formatResponse(best);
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
