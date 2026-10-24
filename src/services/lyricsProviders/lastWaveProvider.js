/**
 * LastWave Lyrics Provider
 * Host: Configured via build secrets VITE_LASTWAVE_LYRICS_URL and VITE_LASTWAVE_LYRICS_TOKEN
 * Interface: fetch(query, signal) => Promise<LyricsSuccess | null>
 */

import { parseLrc, parseTtml } from '../lyrics/parser';

export async function fetchLastWaveLyrics(query, signal) {
  const url = import.meta.env.VITE_LASTWAVE_LYRICS_URL || '';
  const token = import.meta.env.VITE_LASTWAVE_LYRICS_TOKEN || '';

  // If secret is not configured in build/env, return null immediately without failing
  if (!url || !token) {
    return null;
  }

  const { title, artist, duration } = query;
  if (!title) return null;

  try {
    const params = new URLSearchParams({
      title,
      artist: artist || '',
      duration: duration ? String(Math.round(duration)) : '',
    });

    const targetUrl = `${url}${url.includes('?') ? '&' : '?'}${params.toString()}`;
    const res = await fetch(targetUrl, {
      signal,
      headers: {
        'Accept': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!res.ok) return null;

    const data = await res.json();
    if (!data) return null;

    const raw = data.synced || data.lyrics || data.lrc || data.ttml;
    if (typeof raw === 'string') {
      const parsed = raw.includes('<tt') ? parseTtml(raw) : parseLrc(raw);
      if (parsed.lines.length > 0) {
        return {
          lines: parsed.lines,
          isSynced: parsed.isSynced,
          isWordSynced: parsed.isWordSynced,
          plainLyrics: data.plain || parsed.lines.map((l) => l.text).join('\n'),
          isInstrumental: parsed.isInstrumental,
          source: 'LastWave',
        };
      }
    }
  } catch {
    return null;
  }

  return null;
}

export default {
  name: 'LastWave',
  fetch: fetchLastWaveLyrics,
};
