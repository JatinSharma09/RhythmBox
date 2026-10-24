/**
 * QQ Karaoke ("Portato") Lyrics Provider
 * Host: https://lyrics-api.boidu.dev/qq/getLyrics
 * QQ Music karaoke word timings
 * Interface: fetch(query, signal) => Promise<LyricsSuccess | null>
 */

import { parseLrc, parseTtml } from '../lyrics/parser';
import { buildProxiedUrl } from './proxyHelper';

export async function fetchQQKaraoke(query, signal) {
  const { title, artist } = query;
  if (!title) return null;

  try {
    const params = new URLSearchParams({
      track: title,
      artist: artist || '',
    });

    const targetUrl = `https://lyrics-api.boidu.dev/qq/getLyrics?${params.toString()}`;
    const url = buildProxiedUrl(targetUrl);

    const res = await fetch(url, {
      signal,
      headers: { 'Accept': 'application/json, text/plain, */*' },
    });

    if (!res.ok) return null;

    const data = await res.json();
    if (!data) return null;

    // Data may contain raw lyrics or parsed lines
    const rawLyrics = data.lyrics || data.lrc || data.qrc || data.synced;
    if (typeof rawLyrics === 'string') {
      const parsed = rawLyrics.includes('<tt') ? parseTtml(rawLyrics) : parseLrc(rawLyrics);
      if (parsed.lines.length > 0) {
        return {
          lines: parsed.lines,
          isSynced: parsed.isSynced,
          isWordSynced: parsed.isWordSynced,
          plainLyrics: parsed.lines.map((l) => l.text).join('\n'),
          isInstrumental: parsed.isInstrumental,
          source: 'QQ Karaoke',
        };
      }
    }
  } catch {
    return null;
  }

  return null;
}

export default {
  name: 'QQ Karaoke',
  fetch: fetchQQKaraoke,
};
