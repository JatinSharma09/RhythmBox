/**
 * Kugou Lyrics Provider
 * Host: lyrics.kugou.com/search and lyrics.kugou.com/download
 * Interface: fetch(query, signal) => Promise<LyricsSuccess | null>
 */

import { parseLrc } from '../lyrics/parser';
import { buildProxiedUrl } from './proxyHelper';

export async function fetchKugouLyrics(query, signal) {
  const { title, artist, duration } = query;
  if (!title) return null;

  try {
    const keyword = artist ? `${artist} - ${title}` : title;
    const durationMs = duration ? Math.round(duration * 1000) : 0;

    const searchUrl = buildProxiedUrl(
      `https://lyrics.kugou.com/search?ver=1&man=yes&client=pc&keyword=${encodeURIComponent(keyword)}&duration=${durationMs}&hash=`
    );

    const searchRes = await fetch(searchUrl, {
      signal,
      headers: { 'Accept': 'application/json' },
    });

    if (!searchRes.ok) return null;

    const searchData = await searchRes.json();
    const candidates = searchData?.candidates || [];
    if (candidates.length === 0) return null;

    const candidate = candidates[0];
    const { id, accesskey } = candidate;
    if (!id || !accesskey) return null;

    const downloadUrl = buildProxiedUrl(
      `https://lyrics.kugou.com/download?ver=1&client=pc&id=${encodeURIComponent(id)}&accesskey=${encodeURIComponent(accesskey)}&fmt=lrc&charset=utf8`
    );

    const downloadRes = await fetch(downloadUrl, {
      signal,
      headers: { 'Accept': 'application/json' },
    });

    if (!downloadRes.ok) return null;

    const downloadData = await downloadRes.json();
    const base64Content = downloadData?.content;
    if (!base64Content) return null;

    // Decode Base64 UTF-8 content using TextDecoder
    let decodedText = '';
    try {
      const bytes = Uint8Array.from(atob(base64Content), (c) => c.charCodeAt(0));
      decodedText = new TextDecoder('utf-8').decode(bytes);
    } catch {
      decodedText = atob(base64Content);
    }

    if (!decodedText) return null;

    const parsed = parseLrc(decodedText);
    if (!parsed || parsed.lines.length === 0) return null;

    return {
      lines: parsed.lines,
      isSynced: parsed.isSynced,
      isWordSynced: parsed.isWordSynced,
      plainLyrics: parsed.lines.map((l) => l.text).join('\n'),
      isInstrumental: parsed.isInstrumental,
      source: 'Kugou',
    };
  } catch {
    return null;
  }
}

export default {
  name: 'Kugou',
  fetch: fetchKugouLyrics,
};
