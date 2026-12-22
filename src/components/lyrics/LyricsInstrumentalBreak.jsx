import React from 'react';

/**
 * Subtle liquid-glass breathing dots for long instrumental intros/interludes (>5s).
 * Animation pauses cleanly on `lite` tier and `prefers-reduced-motion` via CSS.
 */
const LyricsInstrumentalBreak = ({ instrumentalBreak, align = 'center' }) => {
  if (!instrumentalBreak) return null;

  const pct = Math.min(100, Math.max(0, Math.round((instrumentalBreak.progress || 0) * 100)));

  return (
    <div
      role="status"
      aria-label={instrumentalBreak.type === 'intro' ? 'Instrumental intro' : 'Instrumental break'}
      className={`flex items-center gap-2 py-2 ${
        align === 'left'
          ? 'justify-start'
          : align === 'center'
          ? 'justify-center'
          : 'justify-center md:justify-start'
      }`}
    >
      <div className="rb-glass-pill inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 border border-white/15">
        <span
          className="rb-interlude-dot w-2 h-2 rounded-full bg-white/90"
          style={{ animationDelay: '0ms' }}
        />
        <span
          className="rb-interlude-dot w-2 h-2 rounded-full bg-white/90"
          style={{ animationDelay: '240ms' }}
        />
        <span
          className="rb-interlude-dot w-2 h-2 rounded-full bg-white/90"
          style={{ animationDelay: '480ms' }}
        />
        <span className="ml-1 text-[10px] font-mono text-white/65 tabular-nums">{pct}%</span>
      </div>
    </div>
  );
};

export default React.memo(LyricsInstrumentalBreak);
