import React, { useCallback } from 'react';
import { getInteractiveProps } from '../../utils/a11y';

/**
 * Memoized lyrics line component.
 * Inactive blur and desktop fine-pointer hover crispness live in pure CSS (`src/index.css`)
 * so line transitions only re-render the outgoing and incoming lines.
 */
const LyricsLine = ({
  line,
  idx,
  isActive,
  isRtl,
  isCompact,
  alignment = 'left',
  fontScale,
  wordByWordMode,
  onLineClick,
  registerLineRef,
}) => {
  const handleRef = useCallback(
    (el) => {
      registerLineRef(idx, el);
    },
    [idx, registerLineRef]
  );

  const handleActivate = useCallback(() => {
    onLineClick(line.timeMs);
  }, [line.timeMs, onLineClick]);

  const hasSyllables =
    wordByWordMode && isActive && Array.isArray(line.syllables) && line.syllables.length > 0;
  const originClass =
    alignment === 'center'
      ? 'origin-center'
      : alignment === 'left'
      ? 'origin-left'
      : isCompact
      ? 'origin-center'
      : 'origin-center md:origin-left';
  const justifyClass =
    alignment === 'center'
      ? 'justify-center'
      : alignment === 'left'
      ? 'justify-start'
      : isCompact
      ? 'justify-center'
      : 'justify-center md:justify-start';

  return (
    <div
      ref={handleRef}
      {...getInteractiveProps(handleActivate, `Jump to ${line.text || 'lyric line'}`)}
      onClick={handleActivate}
      dir={isRtl ? 'rtl' : 'ltr'}
      style={{
        fontSize: `${((isCompact ? 1.18 : 1.52) * fontScale).toFixed(2)}rem`,
        lineHeight: 1.45,
      }}
      className={`rb-lyric-line cursor-pointer select-none py-1.5 md:py-2.5 ${originClass} ${
        line.isBackground ? 'italic' : ''
      } ${
        isActive
          ? 'rb-lyric-line-active font-black drop-shadow-[0_2px_20px_rgba(255,255,255,0.35)]'
          : 'font-bold'
      }`}
    >
      {hasSyllables ? (
        <span className={`inline-flex flex-wrap ${justifyClass}`}>
          {line.syllables.map((syl, sIdx) => (
            <span
              key={sIdx}
              data-syllable="true"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #ffffff var(--syllable-fill, 0%), rgba(255, 255, 255, 0.4) var(--syllable-fill, 0%))',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
              className={`inline-block mr-[0.28em] transition-opacity duration-[var(--dur-instant)] ${
                syl.appendToPrevious ? '-ml-[0.2em]' : ''
              }`}
            >
              {syl.text}
            </span>
          ))}
        </span>
      ) : (
        <span>{line.text || '♪'}</span>
      )}
    </div>
  );
};

export default React.memo(LyricsLine);
