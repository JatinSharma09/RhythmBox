/**
 * Unison Community Lyrics Provider
 * Interface: fetch(query, signal) => Promise<LyricsSuccess | null>
 */

import { parseLrc } from '../lyrics/parser';

export async function fetchUnison(query, signal) {
  const { title, artist } = query;
  if (!title) return null;

  try {
    const params = new URLSearchParams({
      track: title,
      artist: artist || '',
    });

    const res = await fetch(`https://unison.boidu.dev/lyrics?${params.toString()}`, {
      signal,
      headers: { 'Accept': 'application/json' },
    });

    if (!res.ok) return null;

    const data = await res.json();
    if (data && (data.lrc || data.synced || data.plain)) {
      const raw = data.lrc || data.synced || data.plain;
      const parsed = parseLrc(raw);
      return {
        lines: parsed.lines,
        isSynced: parsed.isSynced,
        isWordSynced: parsed.isWordSynced,
        plainLyrics: data.plain || '',
        isInstrumental: parsed.isInstrumental,
        source: 'Unison',
      };
    }
  } catch {
    return null;
  }

  return null;
}

export default {
  name: 'Unison',
  fetch: fetchUnison,
};
