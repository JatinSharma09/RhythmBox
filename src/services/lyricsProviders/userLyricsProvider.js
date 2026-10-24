/**
 * User-Supplied Lyrics Provider
 * Supports uploaded .lrc files and pasted lyrics
 */

import { parseLrc } from '../lyrics/parser';

export function parseUserLyrics(rawText, sourceName = 'User Upload') {
  if (!rawText || typeof rawText !== 'string') return null;

  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // Check if text has LRC timestamp tags
  const hasTimestamps = /\[\d{1,2}:\d{2}/.test(trimmed);

  if (hasTimestamps) {
    const parsed = parseLrc(trimmed);
    return {
      lines: parsed.lines,
      isSynced: parsed.isSynced,
      isWordSynced: parsed.isWordSynced,
      plainLyrics: '',
      isInstrumental: parsed.isInstrumental,
      source: sourceName,
    };
  }

  // Plain text fallback
  return {
    lines: [],
    isSynced: false,
    isWordSynced: false,
    plainLyrics: trimmed,
    isInstrumental: false,
    source: sourceName,
  };
}

export default {
  name: 'User',
  parseUserLyrics,
};
