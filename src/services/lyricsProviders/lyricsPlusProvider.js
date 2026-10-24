/**
 * LyricsPlus Provider
 * Mirrors: lyricsplus.binimum.org, lyricsplus.atomix.one
 * Interface: fetch(query, signal) => Promise<LyricsSuccess | null>
 */

import { parseLrc } from '../lyrics/parser';

const MIRRORS = [
  'https://lyricsplus.binimum.org',
  'https://lyricsplus.atomix.one',
];

export async function fetchLyricsPlus(query, signal) {
  const { title, artist, duration } = query;
  if (!title) return null;

  for (const mirror of MIRRORS) {
    try {
      const searchParams = new URLSearchParams({
        title,
        artist: artist || '',
        duration: duration ? String(Math.round(duration)) : '',
      });

      const res = await fetch(`${mirror}/lyrics?${searchParams.toString()}`, {
        signal,
        headers: { 'Accept': 'application/json' },
      });

      if (!res.ok) continue;

      const data = await res.json();
      if (data && (data.synced || data.lyrics || data.plain)) {
        const raw = data.synced || data.lyrics || data.plain;
        const parsed = parseLrc(raw);
        return {
          lines: parsed.lines,
          isSynced: parsed.isSynced,
          isWordSynced: parsed.isWordSynced,
          plainLyrics: data.plain || '',
          isInstrumental: parsed.isInstrumental,
          source: 'LyricsPlus',
        };
      }
    } catch {
      // Continue to next mirror
    }
  }

  return null;
}

export default {
  name: 'LyricsPlus',
  fetch: fetchLyricsPlus,
};
