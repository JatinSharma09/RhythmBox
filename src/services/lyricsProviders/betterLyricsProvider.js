/**
 * BetterLyrics Provider
 * Host: https://lyrics-api.boidu.dev
 * Word-synced lyrics, TTML format
 * Interface: fetch(query, signal) => Promise<LyricsSuccess | null>
 */

import { parseTtml, parseLrc } from '../lyrics/parser';
import { buildProxiedUrl } from './proxyHelper';

export async function fetchBetterLyrics(query, signal) {
  const { title, artist } = query;
  if (!title) return null;

  try {
    const params = new URLSearchParams({
      track: title,
      artist: artist || '',
    });

    const targetUrl = `https://lyrics-api.boidu.dev/?${params.toString()}`;
    const url = buildProxiedUrl(targetUrl);

    const res = await fetch(url, {
      signal,
      headers: { 'Accept': 'application/xml, text/xml, application/json, text/plain, */*' },
    });

    if (!res.ok) return null;

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('json')) {
      const data = await res.json();
      const raw = data.ttml || data.lyrics || data.lrc || data.synced;
      if (raw) {
        const parsed = raw.includes('<tt') ? parseTtml(raw) : parseLrc(raw);
        if (parsed.lines.length > 0) {
          return {
            lines: parsed.lines,
            isSynced: parsed.isSynced,
            isWordSynced: parsed.isWordSynced,
            plainLyrics: parsed.lines.map((l) => l.text).join('\n'),
            isInstrumental: parsed.isInstrumental,
            source: 'BetterLyrics',
          };
        }
      }
    } else {
      const text = await res.text();
      if (text && text.trim()) {
        const parsed = text.includes('<tt') ? parseTtml(text) : parseLrc(text);
        if (parsed.lines.length > 0) {
          return {
            lines: parsed.lines,
            isSynced: parsed.isSynced,
            isWordSynced: parsed.isWordSynced,
            plainLyrics: parsed.lines.map((l) => l.text).join('\n'),
            isInstrumental: parsed.isInstrumental,
            source: 'BetterLyrics',
          };
        }
      }
    }
  } catch {
    return null;
  }

  return null;
}

export default {
  name: 'BetterLyrics',
  fetch: fetchBetterLyrics,
};
