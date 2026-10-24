/**
 * Musixmatch ("Catalog") Lyrics Provider
 * Host: https://apic.musixmatch.com/ws/1.1
 * Interface: fetch(query, signal) => Promise<LyricsSuccess | null>
 */

import { parseLrc } from '../lyrics/parser';
import { buildProxiedUrl } from './proxyHelper';

export async function fetchMusixmatchLyrics(query, signal) {
  const { title, artist, duration } = query;
  if (!title) return null;

  try {
    const params = new URLSearchParams({
      format: 'json',
      q_track: title,
      q_artist: artist || '',
      f_has_lyrics: '1',
      s_track_rating: 'desc',
    });

    if (duration) {
      params.set('f_subtitle_length', String(Math.round(duration)));
      params.set('f_subtitle_length_max_deviation', '10');
    }

    // Check if an app token is configured via env
    const userToken = import.meta.env.VITE_MUSIXMATCH_TOKEN;
    if (userToken) {
      params.set('usertoken', userToken);
    }

    const targetUrl = `https://apic.musixmatch.com/ws/1.1/macro.subtitles.get?${params.toString()}`;
    const url = buildProxiedUrl(targetUrl);

    const res = await fetch(url, {
      signal,
      headers: { 'Accept': 'application/json' },
    });

    if (!res.ok) return null;

    const data = await res.json();
    const body = data?.message?.body?.macro_result_list;
    if (!body) return null;

    const subtitleBody = body.subtitle_list?.[0]?.subtitle?.subtitle_body;
    if (subtitleBody && typeof subtitleBody === 'string') {
      const parsed = parseLrc(subtitleBody);
      if (parsed.lines.length > 0) {
        return {
          lines: parsed.lines,
          isSynced: parsed.isSynced,
          isWordSynced: parsed.isWordSynced,
          plainLyrics: parsed.lines.map((l) => l.text).join('\n'),
          isInstrumental: parsed.isInstrumental,
          source: 'Musixmatch',
        };
      }
    }

    const lyricsBody = body.track_list?.[0]?.track?.lyrics?.lyrics_body;
    if (lyricsBody && typeof lyricsBody === 'string') {
      return {
        lines: [],
        isSynced: false,
        isWordSynced: false,
        plainLyrics: lyricsBody.replace(/\*\*\* This Lyrics is NOT for Commercial use \*\*\*.*/s, '').trim(),
        isInstrumental: false,
        source: 'Musixmatch',
      };
    }
  } catch {
    return null;
  }

  return null;
}

export default {
  name: 'Musixmatch',
  fetch: fetchMusixmatchLyrics,
};
