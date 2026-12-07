/**
 * Spotify Color Lyrics Provider
 * Host: spclient.wg.spotify.com/color-lyrics/v2/track/
 * Requires user connected Spotify session token
 * Interface: fetch(query, signal) => Promise<LyricsSuccess | null>
 */

import { generateProportionalSyllables } from '../lyrics/parser';
import { buildProxiedUrl } from './proxyHelper';

export async function fetchSpotifyLyrics(query, signal) {
  // Check for connected user Spotify token in localStorage or env
  let token = null;
  try {
    token =
      localStorage.getItem('rhythmbox_spotify_token') ||
      localStorage.getItem('spotify_access_token') ||
      import.meta.env.VITE_SPOTIFY_ACCESS_TOKEN ||
      null;
  } catch {
    token = null;
  }

  if (!token) {
    return null;
  }

  const { spotifyId } = query;
  if (!spotifyId) {
    return null;
  }

  try {
    const targetUrl = `https://spclient.wg.spotify.com/color-lyrics/v2/track/${encodeURIComponent(spotifyId)}?format=json&market=from_token`;
    const url = buildProxiedUrl(targetUrl);

    const res = await fetch(url, {
      signal,
      headers: {
        'Accept': 'application/json',
        'Authorization': `Bearer ${token}`,
        'App-Platform': 'WebPlayer',
      },
    });

    if (!res.ok) return null;

    const data = await res.json();
    const rawLines = data?.lyrics?.lines;
    if (!Array.isArray(rawLines) || rawLines.length === 0) return null;

    const lines = [];
    for (let i = 0; i < rawLines.length; i++) {
      const item = rawLines[i];
      const timeMs = parseInt(item.startTimeMs, 10);
      if (Number.isNaN(timeMs)) continue;

      const nextItem = rawLines[i + 1];
      const nextTime = nextItem ? parseInt(nextItem.startTimeMs, 10) : timeMs + 4000;
      const durationMs = Math.max(500, nextTime - timeMs);
      const text = String(item.words || '').trim();

      if (!text) continue;

      const syllables = generateProportionalSyllables(text, timeMs, timeMs + durationMs);

      lines.push({
        timeMs,
        durationMs,
        text,
        syllables,
        isBackground: false,
      });
    }

    if (lines.length === 0) return null;

    return {
      lines,
      isSynced: true,
      isWordSynced: false,
      plainLyrics: lines.map((l) => l.text).join('\n'),
      isInstrumental: false,
      source: 'Spotify',
    };
  } catch {
    return null;
  }
}

export default {
  name: 'Spotify',
  fetch: fetchSpotifyLyrics,
};
