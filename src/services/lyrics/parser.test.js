import { describe, it, expect } from 'vitest';
import {
  parseTimestampMs,
  parseOffset,
  parseLrc,
  parseEnhancedLineWords,
  mergeSplitPhrases,
  isRtlText,
  isBackgroundVocals,
  activeLineIndex,
  parseTtml,
} from './parser';

describe('parser.js Pure Parsing Functions', () => {
  it('parses timestamps in all standard formats', () => {
    // mm:ss.xx
    expect(parseTimestampMs('01', '23', '45')).toBe(83450);
    // mm:ss.xxx
    expect(parseTimestampMs('01', '23', '456')).toBe(83456);
    // mm:ss
    expect(parseTimestampMs('01', '23', '0')).toBe(83000);
  });

  it('extracts offset tag properly', () => {
    expect(parseOffset('[offset: 500]')).toBe(500);
    expect(parseOffset('[offset:-250]')).toBe(-250);
    expect(parseOffset('[offset:0]')).toBe(0);
    expect(parseOffset('No offset tag')).toBe(0);
  });

  it('detects RTL text correctly', () => {
    expect(isRtlText('مرحبا بكم في عالم الموسيقى')).toBe(true);
    expect(isRtlText('שלום עולם')).toBe(true);
    expect(isRtlText('Hello World')).toBe(false);
    expect(isRtlText('नमस्ते दुनिया')).toBe(false);
  });

  it('identifies background vocals in parentheses', () => {
    expect(isBackgroundVocals('(ooh, yeah)')).toBe(true);
    expect(isBackgroundVocals('[Chorus]')).toBe(true);
    expect(isBackgroundVocals('I feel it coming (ooh yeah)')).toBe(false);
    expect(isBackgroundVocals('Regular lyric line')).toBe(false);
  });

  it('parses standard LRC with multiple timestamps and applies offset', () => {
    const lrc = `
[offset: 500]
[00:10.00]First line
[00:20.00][00:30.00]Repeated chorus line
(ooh background)
[00:40.00](backing vocals)
    `.trim();

    const parsed = parseLrc(lrc);
    expect(parsed.isSynced).toBe(true);
    expect(parsed.lines.length).toBe(4);

    // With +500ms offset
    expect(parsed.lines[0].timeMs).toBe(10500);
    expect(parsed.lines[0].text).toBe('First line');
    expect(parsed.lines[0].isBackground).toBe(false);

    // Repeated lines
    expect(parsed.lines[1].timeMs).toBe(20500);
    expect(parsed.lines[1].text).toBe('Repeated chorus line');
    expect(parsed.lines[2].timeMs).toBe(30500);
    expect(parsed.lines[2].text).toBe('Repeated chorus line');

    // Background vocals
    expect(parsed.lines[3].timeMs).toBe(40500);
    expect(parsed.lines[3].isBackground).toBe(true);
  });

  it('parses enhanced LRC with word timestamps into syllables', () => {
    const rawEnhanced = '<00:12.00> I <00:12.40> feel <00:12.80> it <00:13.20> coming';
    const syllables = parseEnhancedLineWords(rawEnhanced, 12000, 15000);

    expect(syllables.length).toBe(4);
    expect(syllables[0].text).toBe('I');
    expect(syllables[0].timeMs).toBe(12000);
    expect(syllables[0].durationMs).toBe(400);

    expect(syllables[1].text).toBe('feel');
    expect(syllables[1].timeMs).toBe(12400);

    expect(syllables[3].text).toBe('coming');
    expect(syllables[3].timeMs).toBe(13200);
  });

  it('merges split phrases matching gap criteria', () => {
    const lines = [
      {
        timeMs: 1000,
        durationMs: 800, // ends at 1800ms
        text: 'Part one',
        syllables: [{ timeMs: 1000, durationMs: 800, text: 'Part one' }],
        isBackground: false,
      },
      {
        timeMs: 2000, // gap is 200ms (< 400ms)
        durationMs: 1000, // total span is 2000ms (< 8000ms)
        text: 'part two',
        syllables: [{ timeMs: 2000, durationMs: 1000, text: 'part two' }],
        isBackground: false,
      },
    ];

    const merged = mergeSplitPhrases(lines);
    expect(merged.length).toBe(1);
    expect(merged[0].text).toBe('Part one part two');
    expect(merged[0].durationMs).toBe(2000);
    expect(merged[0].syllables.length).toBe(2);
  });

  it('performs binary search in activeLineIndex', () => {
    const lines = [
      { timeMs: 10000, text: 'Line 1' },
      { timeMs: 20000, text: 'Line 2' },
      { timeMs: 30000, text: 'Line 3' },
    ];

    expect(activeLineIndex(lines, 5000)).toBe(-1);
    expect(activeLineIndex(lines, 10000)).toBe(0);
    expect(activeLineIndex(lines, 15000)).toBe(0);
    expect(activeLineIndex(lines, 20000)).toBe(1);
    expect(activeLineIndex(lines, 29999)).toBe(1);
    expect(activeLineIndex(lines, 30000)).toBe(2);
    expect(activeLineIndex(lines, 45000)).toBe(2);
  });

  it('parses TTML format with syllable spans properly', () => {
    const ttml = `
<tt xmlns="http://www.w3.org/ns/ttml">
  <body>
    <div>
      <p begin="33.642" end="35.909">
        <span begin="33.642" end="33.958">Look</span>
        <span begin="33.958" end="34.278">at</span>
        <span begin="34.278" end="34.577">the</span>
        <span begin="34.577" end="35.909">stars</span>
      </p>
      <p begin="00:36.381" end="00:40.029">
        <span begin="00:36.381" end="00:36.697">Look</span>
        <span begin="00:36.697" end="00:37.045">how</span>
      </p>
    </div>
  </body>
</tt>
    `.trim();

    const parsed = parseTtml(ttml);
    expect(parsed.isSynced).toBe(true);
    expect(parsed.isWordSynced).toBe(true);
    expect(parsed.lines.length).toBe(2);

    expect(parsed.lines[0].timeMs).toBe(33642);
    expect(parsed.lines[0].durationMs).toBe(2267);
    expect(parsed.lines[0].text).toBe('Look at the stars');
    expect(parsed.lines[0].syllables.length).toBe(4);
    expect(parsed.lines[0].syllables[0].text).toBe('Look');
    expect(parsed.lines[0].syllables[0].timeMs).toBe(33642);

    expect(parsed.lines[1].timeMs).toBe(36381);
    expect(parsed.lines[1].durationMs).toBe(3648);
  });

  it('parses alternating enhanced-LRC lines without skipping due to global regex state', () => {
    const lrc = [
      '[00:01.00]<00:01.00>One <00:01.40>two',
      '[00:03.00]<00:03.00>Three <00:03.50>four',
      '[00:05.00]<00:05.00>Five <00:05.50>six',
      '[00:07.00]<00:07.00>Seven <00:07.50>eight',
    ].join('\n');

    const parsed = parseLrc(lrc);
    expect(parsed.isWordSynced).toBe(true);
    expect(parsed.lines).toHaveLength(4);
    for (const line of parsed.lines) {
      expect(line.syllables).toHaveLength(2);
      expect(line.hasExplicitEnd).toBe(false);
    }
    expect(parsed.lines[1].syllables[0].text).toBe('Three');
    expect(parsed.lines[1].syllables[0].timeMs).toBe(3000);
    expect(parsed.lines[3].syllables[1].text).toBe('eight');
    expect(parsed.lines[3].syllables[1].timeMs).toBe(7500);
  });

  it('keeps standard LRC lines separate when passed through mergeSplitPhrases', () => {
    const lrc = [
      '[00:01.00]First verse line',
      '[00:02.50]Second verse line',
      '[00:04.00]Third verse line',
    ].join('\n');

    const parsed = parseLrc(lrc);
    const afterMerge = mergeSplitPhrases(parsed.lines);
    expect(afterMerge).toHaveLength(3);
    expect(afterMerge[0].text).toBe('First verse line');
    expect(afterMerge[1].text).toBe('Second verse line');
    expect(afterMerge[2].text).toBe('Third verse line');
  });

  it('caps proportional syllable fill across long instrumental gaps while preserving line duration', () => {
    const lrc = [
      '[00:10.00]Short chorus line',
      '[00:35.00]Back after solo',
    ].join('\n');

    const parsed = parseLrc(lrc);
    const first = parsed.lines[0];
    expect(first.durationMs).toBe(25000);

    const lastSyl = first.syllables[first.syllables.length - 1];
    const vocalEndMs = lastSyl.timeMs + lastSyl.durationMs;
    const totalFillMs = vocalEndMs - first.timeMs;
    expect(totalFillMs).toBeLessThanOrEqual(2000);
    expect(first.durationMs - totalFillMs).toBeGreaterThan(20000);
  });

  it('decodes XML entities and detects appendToPrevious spacing in TTML spans', () => {
    const ttml = `
<tt xmlns="http://www.w3.org/ns/ttml">
  <body>
    <div>
      <p begin="00:05.000" end="00:08.000">
        <span begin="00:05.000" end="00:05.300">Don&apos;t</span>
        <span begin="00:05.300" end="00:05.700">say</span>
        <span begin="00:05.700" end="00:06.100">for</span><span begin="00:06.100" end="00:06.600">ev</span><span begin="00:06.600" end="00:07.100">er</span>
        <span begin="00:07.100" end="00:07.500">&amp;</span>
        <span begin="00:07.500" end="00:07.900">&quot;now&#39;s&quot;</span>
      </p>
    </div>
  </body>
</tt>
    `.trim();

    const parsed = parseTtml(ttml);
    expect(parsed.lines).toHaveLength(1);
    const line = parsed.lines[0];
    expect(line.hasExplicitEnd).toBe(true);
    expect(line.text).toBe(`Don't say forever & "now's"`);
    expect(line.syllables[0].text).toBe("Don't");
    expect(line.syllables[2].text).toBe('for');
    expect(line.syllables[2].appendToPrevious).toBe(false);
    expect(line.syllables[3].text).toBe('ev');
    expect(line.syllables[3].appendToPrevious).toBe(true);
    expect(line.syllables[4].text).toBe('er');
    expect(line.syllables[4].appendToPrevious).toBe(true);
    expect(line.syllables[5].text).toBe('&');
    expect(line.syllables[5].appendToPrevious).toBe(false);
  });
});
