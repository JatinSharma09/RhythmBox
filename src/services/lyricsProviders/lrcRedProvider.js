/**
 * lrc.red Lyrics Provider
 * Host: https://lrc.red/s/
 * Looks up word-synced lyrics by ISRC recording code
 * Interface: fetch(query, signal) => Promise<LyricsSuccess | null>
 */

import { parseLrc, parseTtml } from '../lyrics/parser';
import { buildProxiedUrl } from './proxyHelper';

export async function fetchLrcRed(query, signal) {
  const { isrc } = query;
  if (!isrc) return null;

  try {
    const lrcUrl = buildProxiedUrl(`https://lrc.red/s/${encodeURIComponent(isrc)}.lrc`);
    const res = await fetch(lrcUrl, { signal });

    if (res.ok) {
      const text = await res.text();
      if (text && text.trim()) {
        const parsed = parseLrc(text);
        if (parsed && parsed.lines.length > 0) {
          return {
            lines: parsed.lines,
            isSynced: parsed.isSynced,
            isWordSynced: parsed.isWordSynced,
            plainLyrics: parsed.lines.map((l) => l.text).join('\n'),
            isInstrumental: parsed.isInstrumental,
            source: 'lrc.red',
          };
        }
      }
    }

    // Fallback: try TTML format
    const ttmlUrl = buildProxiedUrl(`https://lrc.red/s/${encodeURIComponent(isrc)}.ttml`);
    const ttmlRes = await fetch(ttmlUrl, { signal });
    if (ttmlRes.ok) {
      const xml = await ttmlRes.text();
      if (xml && xml.trim()) {
        const parsed = parseTtml(xml);
        if (parsed && parsed.lines.length > 0) {
          return {
            lines: parsed.lines,
            isSynced: parsed.isSynced,
            isWordSynced: parsed.isWordSynced,
            plainLyrics: parsed.lines.map((l) => l.text).join('\n'),
            isInstrumental: parsed.isInstrumental,
            source: 'lrc.red',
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
  name: 'lrc.red',
  fetch: fetchLrcRed,
};
