/**
 * Syllable-Sync ("Bini") Lyrics Provider
 * Host: lyrics-api.binimum.org
 * Fetches recording-specific word-synced lyrics
 * Interface: fetch(query, signal) => Promise<LyricsSuccess | null>
 */

import { parseLrc, parseTtml } from '../lyrics/parser';
import { buildProxiedUrl } from './proxyHelper';

export async function fetchBiniLyrics(query, signal) {
  const { title, artist, duration, isrc } = query;
  if (!title && !isrc) return null;

  try {
    const params = new URLSearchParams();
    if (isrc) {
      params.set('isrc', isrc);
    } else {
      params.set('track', title);
      if (artist) params.set('artist', artist);
    }

    const targetUrl = `https://lyrics-api.binimum.org/?${params.toString()}`;
    const url = buildProxiedUrl(targetUrl);

    const res = await fetch(url, {
      signal,
      headers: { 'Accept': 'application/json' },
    });

    if (!res.ok) return null;

    const data = await res.json();
    const results = data?.results || [];
    if (results.length === 0) return null;

    // Pick result with closest duration
    let best = results[0];
    if (duration && duration > 0) {
      let minDiff = Infinity;
      for (const item of results) {
        if (item.duration) {
          const diff = Math.abs(item.duration - duration);
          if (diff < minDiff) {
            minDiff = diff;
            best = item;
          }
        }
      }
    }

    // Try fetching .lrc first (enhanced LRC with word timings), or fallback to lyricsUrl
    const isrcCode = best.isrc || best.id;
    let rawContent = null;
    let isTtml = false;

    if (isrcCode) {
      try {
        const lrcUrl = buildProxiedUrl(`https://lrc.red/s/${isrcCode}.lrc`);
        const lrcRes = await fetch(lrcUrl, { signal });
        if (lrcRes.ok) {
          rawContent = await lrcRes.text();
        }
      } catch {
        // Fallback to lyricsUrl
      }
    }

    if (!rawContent && best.lyricsUrl) {
      try {
        const proxiedLyricsUrl = buildProxiedUrl(best.lyricsUrl);
        const urlRes = await fetch(proxiedLyricsUrl, { signal });
        if (urlRes.ok) {
          rawContent = await urlRes.text();
          isTtml = best.lyricsUrl.endsWith('.ttml') || rawContent.includes('<tt');
        }
      } catch {
        // Ignore
      }
    }

    if (!rawContent) return null;

    const parsed = isTtml ? parseTtml(rawContent) : parseLrc(rawContent);
    if (!parsed || parsed.lines.length === 0) return null;

    return {
      lines: parsed.lines,
      isSynced: parsed.isSynced,
      isWordSynced: parsed.isWordSynced,
      plainLyrics: parsed.lines.map((l) => l.text).join('\n'),
      isInstrumental: parsed.isInstrumental,
      source: 'Syllable-Sync (Bini)',
    };
  } catch {
    return null;
  }
}

export default {
  name: 'Syllable-Sync (Bini)',
  fetch: fetchBiniLyrics,
};
