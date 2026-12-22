/**
 * Pure parsing functions for standard and enhanced LRC lyrics
 */

// Regex for timestamp tags: [mm:ss.xx], [mm:ss.xxx], [mm:ss], [mm:ss:xx]
const TIME_TAG_REGEX = /\[(\d{1,2}):(\d{2})(?:[.:](\d{2,3}))?\]/g;
const WORD_TAG_REGEX = /<(\d{1,2}):(\d{2})(?:[.:](\d{2,3}))?>/g;
const HAS_WORD_TAG_REGEX = /<(\d{1,2}):(\d{2})(?:[.:](\d{2,3}))?>/;
const OFFSET_TAG_REGEX = /\[offset:\s*([+-]?\d+)\s*\]/i;
const RTL_REGEX = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const XML_ENTITY_REGEX = /&(apos|quot|amp|lt|gt|#39|#039);/g;
const XML_ENTITIES = {
  apos: "'",
  '#39': "'",
  '#039': "'",
  quot: '"',
  amp: '&',
  lt: '<',
  gt: '>',
};

function decodeXmlEntities(str) {
  if (!str) return '';
  return String(str).replace(XML_ENTITY_REGEX, (match, entity) => XML_ENTITIES[entity] ?? match);
}

function joinSyllablesText(syllables) {
  return syllables.reduce(
    (acc, syl, idx) => (idx === 0 ? syl.text : acc + (syl.appendToPrevious ? '' : ' ') + syl.text),
    ''
  );
}

/**
 * Parse single timestamp string to milliseconds
 * Supports [mm:ss.xx], [mm:ss.xxx], [mm:ss], [mm:ss:xx]
 */
export function parseTimestampMs(minStr, secStr, fracStr = '0') {
  const min = parseInt(minStr, 10);
  const sec = parseInt(secStr, 10);
  let fracMs = 0;
  if (fracStr) {
    if (fracStr.length === 3) {
      fracMs = parseInt(fracStr, 10);
    } else {
      fracMs = parseInt(fracStr.padEnd(3, '0'), 10);
    }
  }
  return min * 60 * 1000 + sec * 1000 + fracMs;
}

/**
 * Extract [offset:+/-ms] tag if present
 */
export function parseOffset(lrcContent) {
  if (!lrcContent) return 0;
  const match = lrcContent.match(OFFSET_TAG_REGEX);
  if (match && match[1]) {
    const val = parseInt(match[1], 10);
    return Number.isFinite(val) ? val : 0;
  }
  return 0;
}

/**
 * Detect Arabic, Hebrew or Persian RTL text
 */
export function isRtlText(text) {
  if (!text) return false;
  return RTL_REGEX.test(text);
}

/**
 * Parse line text for background vocals: (ooh, yeah)
 */
export function isBackgroundVocals(text) {
  if (!text) return false;
  const trimmed = text.trim();
  return (
    (trimmed.startsWith('(') && trimmed.endsWith(')')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  );
}

/**
 * Parse an enhanced LRC line with word stamps <mm:ss.xx>
 */
export function parseEnhancedLineWords(rawText, lineStartMs, lineEndMs, offsetMs = 0) {
  const syllables = [];
  const parts = rawText.split(/(<(?:\d{1,2}):(?:\d{2})(?:[.:](?:\d{2,3}))?>)/g);

  let currentStampMs = lineStartMs;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;

    const tagMatch = part.match(/<(\d{1,2}):(\d{2})(?:[.:](\d{2,3}))?>/);
    if (tagMatch) {
      currentStampMs = parseTimestampMs(tagMatch[1], tagMatch[2], tagMatch[3]) + offsetMs;
      continue;
    }

    const text = part;
    if (!text.trim()) continue;

    const appendToPrevious = !text.startsWith(' ') && syllables.length > 0;
    syllables.push({
      timeMs: currentStampMs,
      durationMs: 0, // Calculated in pass below
      text: text.trim(),
      isBackground: isBackgroundVocals(text),
      appendToPrevious,
    });
  }

  // Calculate syllable durations
  for (let s = 0; s < syllables.length; s++) {
    const nextSyl = syllables[s + 1];
    if (nextSyl) {
      syllables[s].durationMs = Math.max(50, nextSyl.timeMs - syllables[s].timeMs);
    } else {
      syllables[s].durationMs = Math.max(50, Math.min(lineEndMs - syllables[s].timeMs, 800));
    }
  }

  return syllables;
}

/**
 * Generate proportional syllables for standard line-level LRC
 */
export function generateProportionalSyllables(text, lineStartMs, lineEndMs) {
  const wordsRaw = text.trim().split(/\s+/).filter(Boolean);
  if (wordsRaw.length === 0) return [];

  const lineDuration = Math.max(800, lineEndMs - lineStartMs);
  const estimatedMax = Math.max(1800, wordsRaw.length * 480);
  const activeSpan = Math.min(lineDuration * 0.94, estimatedMax);
  const weights = wordsRaw.map((w) => Math.max(1, w.length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  let curMs = lineStartMs;
  return wordsRaw.map((word, i) => {
    const dur = Math.round((weights[i] / totalWeight) * activeSpan);
    const start = curMs;
    curMs += dur;
    return {
      timeMs: start,
      durationMs: dur,
      text: word,
      isBackground: isBackgroundVocals(word),
      appendToPrevious: false,
    };
  });
}

/**
 * Parse standard LRC or enhanced LRC into LyricLine[]
 */
export function parseLrc(lrcContent) {
  if (!lrcContent || typeof lrcContent !== 'string') {
    return { lines: [], isSynced: false, isWordSynced: false, isInstrumental: false };
  }

  const offsetMs = parseOffset(lrcContent);
  const rawLines = lrcContent.split(/\r?\n/);
  const lineEntries = [];
  let hasEnhancedTags = false;
  let isInstrumental = false;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (/\[re:\s*instrumental\]/i.test(trimmed) || /\[au:\s*instrumental\]/i.test(trimmed)) {
      isInstrumental = true;
    }

    // Find all timestamp tags at the beginning/throughout the line
    const matches = [...trimmed.matchAll(TIME_TAG_REGEX)];
    if (matches.length === 0) continue;

    if (HAS_WORD_TAG_REGEX.test(trimmed)) {
      hasEnhancedTags = true;
    }

    // Clean text by stripping all leading timestamp tags
    const textWithWordTags = trimmed.replace(TIME_TAG_REGEX, '').trim();
    const plainText = textWithWordTags.replace(WORD_TAG_REGEX, '').trim();

    for (const match of matches) {
      const timeMs = parseTimestampMs(match[1], match[2], match[3]) + offsetMs;
      lineEntries.push({
        timeMs,
        rawText: textWithWordTags,
        text: plainText,
        isBackground: isBackgroundVocals(plainText),
      });
    }
  }

  if (lineEntries.length === 0) {
    return { lines: [], isSynced: false, isWordSynced: false, isInstrumental };
  }

  // Sort chronologically
  lineEntries.sort((a, b) => a.timeMs - b.timeMs);

  // Compute line durations and syllables
  const lines = lineEntries.map((item, idx) => {
    const nextItem = lineEntries[idx + 1];
    const durationMs = nextItem ? Math.max(500, nextItem.timeMs - item.timeMs) : 4000;
    const lineEndMs = item.timeMs + durationMs;

    let syllables = [];
    if (HAS_WORD_TAG_REGEX.test(item.rawText)) {
      syllables = parseEnhancedLineWords(item.rawText, item.timeMs, lineEndMs, offsetMs);
    } else {
      syllables = generateProportionalSyllables(item.text, item.timeMs, lineEndMs);
    }

    return {
      timeMs: item.timeMs,
      durationMs,
      text: item.text,
      syllables,
      isBackground: item.isBackground,
      hasExplicitEnd: false,
    };
  });

  return {
    lines,
    isSynced: true,
    isWordSynced: hasEnhancedTags,
    isInstrumental,
  };
}

/**
 * Merge split phrases:
 * - gap under 1000ms between words
 * - gap under 400ms between lines
 * - merged span under 8000ms
 * - merged text under 140 characters
 */
export function mergeSplitPhrases(lines) {
  if (!lines || lines.length <= 1) return lines || [];

  const merged = [];
  let curr = { ...lines[0], syllables: [...lines[0].syllables] };

  for (let i = 1; i < lines.length; i++) {
    const next = lines[i];
    const lineGap = next.timeMs - (curr.timeMs + curr.durationMs);
    const combinedSpan = (next.timeMs + next.durationMs) - curr.timeMs;
    const combinedText = `${curr.text} ${next.text}`.trim();

    const canMerge =
      curr.hasExplicitEnd !== false &&
      next.hasExplicitEnd !== false &&
      lineGap >= 0 &&
      lineGap < 400 &&
      combinedSpan <= 8000 &&
      combinedText.length <= 140 &&
      curr.isBackground === next.isBackground;

    if (canMerge) {
      curr.text = combinedText;
      curr.durationMs = combinedSpan;
      curr.syllables = [...curr.syllables, ...next.syllables];
    } else {
      merged.push(curr);
      curr = { ...next, syllables: [...next.syllables] };
    }
  }

  merged.push(curr);
  return merged;
}

/**
 * Binary search to find active line index at positionMs
 * Returns index of line where line.timeMs <= positionMs, or -1 if before first line
 */
export function activeLineIndex(lines, positionMs) {
  if (!lines || lines.length === 0) return -1;
  if (positionMs < lines[0].timeMs) return -1;

  let low = 0;
  let high = lines.length - 1;
  let result = 0;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (lines[mid].timeMs <= positionMs) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return result;
}

/**
 * Parse TTML timestamp string to milliseconds
 * Supports "00:01:23.456", "01:23.456", "83.456s", "83.456"
 */
export function parseTtmlTimeMs(timeStr) {
  if (!timeStr) return 0;
  const str = String(timeStr).trim().replace(/s$/i, '');
  if (str.includes(':')) {
    const parts = str.split(':');
    if (parts.length === 3) {
      return Math.round(parseFloat(parts[0]) * 3600000 + parseFloat(parts[1]) * 60000 + parseFloat(parts[2]) * 1000);
    } else if (parts.length === 2) {
      return Math.round(parseFloat(parts[0]) * 60000 + parseFloat(parts[1]) * 1000);
    }
  }
  const sec = parseFloat(str);
  return Number.isFinite(sec) ? Math.round(sec * 1000) : 0;
}

/**
 * Parse standard TTML string into LyricLine[]
 */
export function parseTtml(ttmlContent) {
  if (!ttmlContent || typeof ttmlContent !== 'string') {
    return { lines: [], isSynced: false, isWordSynced: false, isInstrumental: false };
  }

  const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  const spanRegex = /<span\b([^>]*)>([\s\S]*?)<\/span>/gi;
  const attrRegex = /([a-zA-Z0-9_:-]+)\s*=\s*["']([^"']*)["']/g;

  function extractAttrs(attrString) {
    const attrs = {};
    let match;
    attrRegex.lastIndex = 0;
    while ((match = attrRegex.exec(attrString)) !== null) {
      attrs[match[1].toLowerCase()] = match[2];
    }
    return attrs;
  }

  const lines = [];
  let pMatch;
  let hasWordLevelSync = false;

  while ((pMatch = pRegex.exec(ttmlContent)) !== null) {
    const pAttrs = extractAttrs(pMatch[1]);
    const innerHtml = pMatch[2];

    const rawBegin = pAttrs['begin'] || pAttrs['lrc:begin'] || pAttrs['itunes:begin'];
    const rawEnd = pAttrs['end'] || pAttrs['lrc:end'] || pAttrs['itunes:end'];

    const beginMs = parseTtmlTimeMs(rawBegin);
    const endMs = parseTtmlTimeMs(rawEnd);
    const lineDurationMs = endMs > beginMs ? endMs - beginMs : 4000;
    const isBackground =
      pAttrs['ttm:role'] === 'background' ||
      pAttrs['lrc:role'] === 'background' ||
      pAttrs['role'] === 'background';

    const syllables = [];
    let spanMatch;
    let prevSpanEndIndex = 0;
    spanRegex.lastIndex = 0;

    while ((spanMatch = spanRegex.exec(innerHtml)) !== null) {
      const sAttrs = extractAttrs(spanMatch[1]);
      const sBeginRaw = sAttrs['begin'] || sAttrs['lrc:begin'];
      const sEndRaw = sAttrs['end'] || sAttrs['lrc:end'];
      const rawSpanText = decodeXmlEntities(spanMatch[2].replace(/<[^>]+>/g, ''));
      const sText = rawSpanText.trim();

      if (sText) {
        const between = syllables.length > 0 ? innerHtml.slice(prevSpanEndIndex, spanMatch.index) : '';
        const appendToPrevious =
          syllables.length > 0 && !/\s/.test(between) && !/^\s/.test(rawSpanText);
        const sBegin = sBeginRaw ? parseTtmlTimeMs(sBeginRaw) : beginMs;
        const sEnd = sEndRaw ? parseTtmlTimeMs(sEndRaw) : sBegin + 300;
        const sDuration = Math.max(50, sEnd - sBegin);

        syllables.push({
          timeMs: sBegin,
          durationMs: sDuration,
          text: sText,
          isBackground,
          appendToPrevious,
        });
        hasWordLevelSync = true;
      }
      prevSpanEndIndex = spanMatch.index + spanMatch[0].length;
    }

    const plainText = syllables.length > 0
      ? joinSyllablesText(syllables)
      : decodeXmlEntities(innerHtml.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (!plainText) continue;

    const lineSyllables = syllables.length > 0
      ? syllables
      : generateProportionalSyllables(plainText, beginMs, beginMs + lineDurationMs);

    lines.push({
      timeMs: beginMs,
      durationMs: lineDurationMs,
      text: plainText,
      syllables: lineSyllables,
      isBackground: isBackground || isBackgroundVocals(plainText),
      hasExplicitEnd: Boolean(rawEnd),
    });
  }

  // Sort lines chronologically
  lines.sort((a, b) => a.timeMs - b.timeMs);

  return {
    lines,
    isSynced: lines.length > 0,
    isWordSynced: hasWordLevelSync,
    isInstrumental: false,
  };
}
