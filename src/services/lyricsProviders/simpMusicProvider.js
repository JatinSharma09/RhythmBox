/**
 * SimpMusic ("Video-Match") Lyrics Provider
 * Host: https://api-lyrics.simpmusic.org/v1/
 * Matches on the playing track / video
 * Interface: fetch(query, signal) => Promise<LyricsSuccess | null>
 */

import { parseLrc, parseTtml } from '../lyrics/parser';
import { buildProxiedUrl } from './proxyHelper';

export async function fetchSimpMusicLyrics(query, signal) {
  const { title, artist, videoId } = query;
  if (!title && !videoId) return null;

  try {
    let endpoint = '';
    if (videoId) {
      endpoint = `https://api-lyrics.simpmusic.org/v1/lyrics?videoId=${encodeURIComponent(videoId)}`;
    } else {
      const q = artist ? `${artist} - ${title}` : title;
      endpoint = `https://api-lyrics.simpmusic.org/v1/lyrics?query=${encodeURIComponent(q)}`;
    }

    const url = buildProxiedUrl(endpoint);
    const res = await fetch(url, {
      signal,
      headers: { 'Accept': 'application/json' },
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
          source: 'SimpMusic',
        };
      }
    }
  } catch {
    return null;
  }

  return null;
}

export default {
  name: 'SimpMusic',
  fetch: fetchSimpMusicLyrics,
};
