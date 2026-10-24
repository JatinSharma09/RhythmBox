/**
 * RhythmBox Lyrics Service
 * Provides synchronized (LRC) and plain lyrics with millisecond precision.
 * Features:
 * - Direct JioSaavn API lyrics fallback
 * - LRCLIB synced lyrics integration with track & artist normalization
 * - Millisecond-accurate LRC parser
 * - Memory & SessionStorage caching for instant retrieval
 */

import api from './apiClient';

const lyricsCache = new Map();

/**
 * Clean track title for optimal database matching
 */
export function cleanTrackTitle(title) {
  if (!title) return '';
  return String(title)
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s*\(.*?(from|feat|soundtrack|ost|remix|version|video|original).*?\)/gi, '')
    .replace(/\s*\[.*?\]/g, '')
    .trim();
}

/**
 * Clean artist name to primary artist
 */
export function cleanArtistName(artist) {
  if (!artist) return '';
  return String(artist)
    .split(',')[0]
    .split('&')[0]
    .split(' feat')[0]
    .trim();
}

/**
 * Parse standard LRC format into sorted timestamped lines
 */
export function parseLrc(lrcString) {
  if (!lrcString || typeof lrcString !== 'string') return [];
  const lines = lrcString.split('\n');
  const result = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Matches [mm:ss.xx] or [mm:ss.xxx]
    const matches = [...trimmed.matchAll(/\[(\d{1,2}):(\d{2})(?:\.(\d{2,3}))?\]/g)];
    if (matches.length === 0) continue;

    const text = trimmed.replace(/\[\d{1,2}:\d{2}(?:\.\d{2,3})?\]/g, '').trim();

    for (const match of matches) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseInt(match[2], 10);
      const fracStr = match[3] || '0';
      const fraction = fracStr.length === 3 ? parseInt(fracStr, 10) / 1000 : parseInt(fracStr, 10) / 100;
      const time = minutes * 60 + seconds + fraction;

      result.push({ time, text });
    }
  }

  result.sort((a, b) => a.time - b.time);
  return result;
}

/**
 * Fetch lyrics for a given track
 * @param {Object} track - Song object with id, title, artist, duration
 * @returns {Promise<{ isSynced: boolean, syncedLines: Array, plainLines: Array, raw: string } | null>}
 */
export async function getLyrics(track) {
  if (!track || (!track.title && !track.name)) return null;

  const trackId = String(track.id || '');
  const title = track.title || track.name;
  const artist = track.artist || track.artists?.primary?.[0]?.name || '';
  const duration = Math.round(track.duration || 0);

  const cacheKey = `lyrics_${trackId}_${cleanTrackTitle(title)}_${cleanArtistName(artist)}`;

  // 1. Check memory cache
  if (lyricsCache.has(cacheKey)) {
    return lyricsCache.get(cacheKey);
  }

  // 2. Check sessionStorage
  try {
    const saved = sessionStorage.getItem(cacheKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      lyricsCache.set(cacheKey, parsed);
      return parsed;
    }
  } catch (_e) {
    // Ignore sessionStorage errors
  }

  let lyricsData = null;

  // 3. Try LRCLIB exact get
  const cleanTitle = cleanTrackTitle(title);
  const cleanArtist = cleanArtistName(artist);

  try {
    const lrclibParams = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: cleanArtist,
    });
    if (duration > 0) {
      lrclibParams.append('duration', duration.toString());
    }

    const res = await fetch(`https://lrclib.net/api/get?${lrclibParams.toString()}`, {
      headers: { 'Accept': 'application/json' },
    });

    if (res.ok) {
      const json = await res.json();
      if (json.syncedLyrics) {
        lyricsData = {
          isSynced: true,
          syncedLines: parseLrc(json.syncedLyrics),
          plainLines: json.plainLyrics ? json.plainLyrics.split('\n') : [],
          raw: json.syncedLyrics,
        };
      } else if (json.plainLyrics) {
        lyricsData = {
          isSynced: false,
          syncedLines: [],
          plainLines: json.plainLyrics.split('\n').map((l) => l.trim()),
          raw: json.plainLyrics,
        };
      }
    }
  } catch (err) {
    console.warn('LRCLIB exact match failed:', err.message);
  }

  // 4. Try LRCLIB search fallback if exact match wasn't found
  if (!lyricsData && cleanTitle) {
    try {
      const query = `${cleanTitle} ${cleanArtist}`.trim();
      const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`, {
        headers: { 'Accept': 'application/json' },
      });

      if (res.ok) {
        const results = await res.json();
        if (Array.isArray(results) && results.length > 0) {
          const match = results.find((r) => r.syncedLyrics) || results[0];
          if (match.syncedLyrics) {
            lyricsData = {
              isSynced: true,
              syncedLines: parseLrc(match.syncedLyrics),
              plainLines: match.plainLyrics ? match.plainLyrics.split('\n') : [],
              raw: match.syncedLyrics,
            };
          } else if (match.plainLyrics) {
            lyricsData = {
              isSynced: false,
              syncedLines: [],
              plainLines: match.plainLyrics.split('\n').map((l) => l.trim()),
              raw: match.plainLyrics,
            };
          }
        }
      }
    } catch (err) {
      console.warn('LRCLIB search fallback failed:', err.message);
    }
  }

  // 5. Try JioSaavn API lyrics endpoint
  if (!lyricsData && trackId) {
    try {
      const saavnRes = await api.getSongLyrics?.(trackId);
      if (saavnRes?.lyrics) {
        lyricsData = {
          isSynced: false,
          syncedLines: [],
          plainLines: saavnRes.lyrics.split('\n').map((l) => l.trim()),
          raw: saavnRes.lyrics,
        };
      }
    } catch (_e) {
      // Ignore fallback error
    }
  }

  // Save to caches if found
  if (lyricsData) {
    lyricsCache.set(cacheKey, lyricsData);
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify(lyricsData));
    } catch (_e) {
      // Ignore quota errors
    }
  }

  return lyricsData;
}

export default {
  getLyrics,
  parseLrc,
  cleanTrackTitle,
  cleanArtistName,
};
