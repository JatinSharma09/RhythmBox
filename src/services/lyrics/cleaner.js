/**
 * Track title cleaner and plausibleDuration validator for lyrics matching
 */

const REMOVE_PATTERNS = [
  /\s*\(.*?(official\s*(music\s*)?video|lyrics?|remaster(ed)?|soundtrack|ost|remix|version|video|visualizer|audio).*?\)/gi,
  /\s*\[.*?(official\s*(music\s*)?video|lyrics?|remaster(ed)?|soundtrack|ost|remix|version|video|visualizer|audio).*?\]/gi,
  /\s*-\s*official\s*(music\s*)?video/gi,
  /\s*-\s*official\s*audio/gi,
  /\s*\(?(feat\.?|ft\.?)\s+[^)]+\)?/gi,
  /\s*\[?(feat\.?|ft\.?)\s+[^\]]+\]?/gi,
  /\s*(hd|4k|8k|hq|audio)\b/gi,
];

/**
 * Clean track title by stripping noise, tags, and featured artists
 */
export function cleanTrackTitle(title) {
  if (!title) return '';
  let cleaned = String(title)
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');

  for (const pattern of REMOVE_PATTERNS) {
    cleaned = cleaned.replace(pattern, ' ');
  }

  // Remove multiple spaces and trim
  return cleaned.replace(/\s+/g, ' ').trim();
}

/**
 * Clean artist name to primary artist
 */
export function cleanArtistName(artist) {
  if (!artist) return '';
  return String(artist)
    .split(',')[0]
    .split('&')[0]
    .split(/\s+(feat\.?|ft\.?)\s+/i)[0]
    .trim();
}

/**
 * Reject wrong-song matches (plausibleDuration):
 * - skip check if duration is unknown (<= 0), fewer than 3 lines, or track is under 60s
 * - otherwise reject if:
 *   1. last line ends more than 45s after track duration
 *   2. ends before 50% of track duration with a gap over 90s
 */
export function isPlausibleDuration(lines, trackDurationSec) {
  if (!lines || lines.length < 3) return true;
  if (!trackDurationSec || trackDurationSec < 60) return true;

  const trackDurationMs = trackDurationSec * 1000;
  const lastLine = lines[lines.length - 1];
  const lastLineEndMs = lastLine.timeMs + (lastLine.durationMs || 3000);

  // 1. Last line ends more than 45s after the track duration
  if (lastLineEndMs > trackDurationMs + 45000) {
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
