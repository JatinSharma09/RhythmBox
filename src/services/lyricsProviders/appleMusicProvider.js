/**
 * Apple Music Syllable-Timed Lyrics Provider
 * Mirrors: lyrics.paxsenix.org/apple-music/lyrics with song matching via itunes.apple.com/search
 * Interface: fetch(query, signal) => Promise<LyricsSuccess | null>
 */

export async function fetchAppleMusicLyrics(query, signal) {
  const { title, artist, duration } = query;
  if (!title) return null;

  try {
    // 1. Match track on iTunes Search API (Direct CORS: *)
    const searchTerm = artist ? `${artist} ${title}` : title;
    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(searchTerm)}&entity=song&limit=5`;

    const searchRes = await fetch(itunesUrl, {
      signal,
      headers: { 'Accept': 'application/json' },
    });

    if (!searchRes.ok) return null;

    const searchData = await searchRes.json();
    const results = searchData?.results || [];
    if (results.length === 0) return null;

    // Pick best match by duration proximity if duration is known
    let bestMatch = results[0];
    if (duration && duration > 0) {
      const durationMs = duration * 1000;
      let minDiff = Infinity;
      for (const item of results) {
        if (item.trackTimeMillis) {
          const diff = Math.abs(item.trackTimeMillis - durationMs);
          if (diff < minDiff) {
            minDiff = diff;
            bestMatch = item;
          }
        }
      }
      // If closest track is off by more than 20 seconds, proceed with caution or reject
      if (minDiff > 20000 && results.length > 1) {
        bestMatch = results[0];
      }
    }

    const trackId = bestMatch.trackId;
    if (!trackId) return null;

    // 2. Fetch syllable-timed lyrics from Paxsenix mirror (Direct CORS: *)
    const lyricUrl = `https://lyrics.paxsenix.org/apple-music/lyrics?id=${trackId}`;
    const lyricRes = await fetch(lyricUrl, {
      signal,
      headers: { 'Accept': 'application/json' },
    });

    if (!lyricRes.ok) return null;

    const data = await lyricRes.json();
    if (!data || !Array.isArray(data.content) || data.content.length === 0) {
      return null;
    }

    // 3. Map Apple syllable-timed structure to RhythmBox LyricLine / LyricSyllable
    const lines = [];
    for (const item of data.content) {
      if (!item) continue;

      const timeMs = Math.round(Number(item.timestamp) || 0);
      const endMs = Math.round(Number(item.endtime) || (timeMs + 3000));
      const durationMs = item.duration ? Math.round(Number(item.duration)) : Math.max(500, endMs - timeMs);
      const isBackground = !!item.background;

      let syllables = [];
      let lineText = '';

      if (Array.isArray(item.text)) {
        syllables = item.text
          .filter(Boolean)
          .map((syl) => {
            const sTime = Math.round(Number(syl.timestamp) || timeMs);
            const sEnd = Math.round(Number(syl.endtime) || (sTime + 250));
            const sDur = syl.duration ? Math.round(Number(syl.duration)) : Math.max(50, sEnd - sTime);
            return {
              timeMs: sTime,
              durationMs: sDur,
              text: String(syl.text || '').trim(),
              isBackground,
              appendToPrevious: Boolean(syl.part),
            };
          })
          .filter((s) => s.text.length > 0);

        lineText = syllables.map((s) => s.text).join(' ');
      } else if (typeof item.text === 'string') {
        lineText = item.text.trim();
      }

      if (!lineText) continue;

      lines.push({
        timeMs,
        durationMs,
        text: lineText,
        syllables,
        isBackground,
      });
    }

    if (lines.length === 0) return null;

    return {
      lines,
      isSynced: true,
      isWordSynced: lines.some((l) => l.syllables.length > 0),
      plainLyrics: lines.map((l) => l.text).join('\n'),
      isInstrumental: false,
      source: 'Apple Music',
    };
  } catch {
    return null;
  }
}

export default {
  name: 'Apple Music',
  fetch: fetchAppleMusicLyrics,
};
