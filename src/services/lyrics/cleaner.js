/**
 * Track title cleaner and plausibleDuration validator for lyrics matching
 * Specially optimized for Bollywood / Indian / Global soundtracks and streaming metadata
 */

const REMOVE_PATTERNS = [
  // 1. Movie / Soundtrack attribution: (From "Movie"), [From "Movie"], - From "Movie", | From Movie
  /\s*[([]\s*(?:from\s+["']?|theme\s+from\s+["']?|from\s+the\s+(?:film|movie|album)\s+["']?)[^()[\]]+[)\]]/gi,
  /\s*[-|]\s*(?:from\s+["']?|theme\s+from\s+["']?|from\s+the\s+(?:film|movie|album)\s+["']?)[^-\n|]+/gi,

  // 2. Soundtrack / OST / Audio tags in parentheses or brackets
  /\s*[([]\s*.*?(?:official\s*(?:music\s*)?video|official\s*audio|original\s*motion\s*picture\s*soundtrack|original\s*soundtrack|motion\s*picture\s*soundtrack|soundtrack|ost|film\s*version|album\s*version|full\s*(?:song|audio)|audio\s*song|visualizer|lyric\s*video|lyrics?\s*video).*?[)\]]/gi,

  // 3. Modifiers in parentheses or brackets: Remaster, Slowed + Reverb, Lofi, Remix, Reprise, Live, Unplugged, Sped Up
  /\s*[([]\s*.*?(?:remaster(?:ed)?|slowed\s*(?:\+|and|&)\s*reverb|sped\s*up|lo-?fi\s*(?:mix|remix|version|flip)?|remix|reprise|unplugged|acoustic|cover|live|extended\s*mix|radio\s*edit).*?[)\]]/gi,

  // 4. Double-quoted tags: "Official Audio", "Full Song", "Video"
  /\s*["“][^"“”]*(?:official\s*(?:music\s*)?video|official\s*audio|soundtrack|ost|full\s*(?:song|audio)|audio\s*song|visualizer|lyric\s*video|remix|lo-?fi|slowed)[^"“”]*["”]/gi,

  // 5. Dash / pipe suffixes: - Official Music Video, - Lofi Mix, - Slowed + Reverb
  /\s*[-|]\s*(?:official\s*(?:music\s*)?video|official\s*audio|lyric\s*video|visualizer|slowed\s*(?:\+|and|&)\s*reverb|sped\s*up|lo-?fi\s*(?:mix|remix)?|acoustic|remix|unplugged|live\s*version)\b[^-|]*/gi,

  // 6. Featured artist in parentheses or brackets: (feat. Artist), [ft. Artist]
  /\s*[([]\s*(?:feat\.?|ft\.?|featuring)\s+[^()[\]]+[)\]]/gi,

  // 7. Title attribution like " by Shankar Mahadevan" or " - by Artist"
  /\s+by\s+[^()[\]\n\-_|]+/gi,

  // 8. Audio/Video quality badges: HD, 4K, 8K, HQ
  /\s*\b(?:hd|4k|8k|hq)\b/gi,
];

/**
 * Clean track title by stripping noise, tags, and featured artists
 */
export function cleanTrackTitle(title) {
  if (!title) return '';
  let cleaned = String(title)
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

  for (const pattern of REMOVE_PATTERNS) {
    cleaned = cleaned.replace(pattern, ' ');
  }

  // Remove leading/trailing quotes, hyphens, slashes, and whitespace
  cleaned = cleaned
    .replace(/^["'\s\-/|]+|["'\s\-/|]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned;
}

/**
 * Clean artist name to primary artist (supports extracting from "Title by Artist")
 */
export function cleanArtistName(artist, title = '') {
  let cleaned = String(artist || '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');

  // Split at comma, ampersand, slash, pipe, or feat/ft
  cleaned = cleaned
    .split(/[,&/|;]/)[0]
    .split(/\s+(?:feat\.?|ft\.?|featuring)\s+/i)[0]
    .replace(/^["'\s]+|["'\s]+$/g, '')
    .trim();

  // If artist is empty or Unknown Artist, check if title has "by <Artist>"
  if ((!cleaned || cleaned.toLowerCase() === 'unknown artist') && title) {
    const byMatch = String(title).match(/\s+by\s+([^()[\]\n\-_|]+)/i);
    if (byMatch && byMatch[1]?.trim()) {
      cleaned = byMatch[1].trim();
    }
  }

  return cleaned;
}

/**
 * Reject wrong-song matches (plausibleDuration):
 * - skip check if duration is unknown (<= 0), fewer than 3 lines, or track is under 60s
 * - otherwise reject if:
 *   1. last line ends significantly after track duration (scales gracefully with song length)
 *   2. ends before 50% of track duration with a gap over 90s
 */
export function isPlausibleDuration(lines, trackDurationSec) {
  if (!lines || lines.length < 3) return true;
  if (!trackDurationSec || trackDurationSec < 60) return true;

  const trackDurationMs = trackDurationSec * 1000;
  const lastLine = lines[lines.length - 1];
  const lastLineEndMs = lastLine.timeMs + (lastLine.durationMs || 3000);

  // 1. Last line ends significantly after track duration
  // Uses proportional delta (at least 75s, or up to 25% of track duration)
  const maxOverMs = Math.max(75000, trackDurationMs * 0.25);
  if (lastLineEndMs > trackDurationMs + maxOverMs) {
    return false;
  }

  // 2. Ends before 50% of track duration with a gap over 90s
  const halfTrackMs = trackDurationMs * 0.5;
  const endGapMs = trackDurationMs - lastLineEndMs;
  if (lastLineEndMs < halfTrackMs && endGapMs > 90000) {
    return false;
  }

  return true;
}
