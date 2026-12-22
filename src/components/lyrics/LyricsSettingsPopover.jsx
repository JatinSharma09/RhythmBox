import React from 'react';
import {
  MdClose,
  MdContentCopy,
  MdAdd,
  MdRemove,
  MdFormatAlignLeft,
  MdFormatAlignCenter,
  MdDevices,
} from 'react-icons/md';
import { AVAILABLE_PROVIDERS } from '../../services/lyricsProviders';

const LyricsSettingsPopover = ({
  menuRef,
  lyrics,
  preferredProvider,
  onChangeProvider,
  fontScale,
  onScaleChange,
  lyricsAlignment = 'left',
  onAlignmentChange,
  syncOffsetMs,
  onOffsetChange,
  wordByWordMode,
  onToggleWordByWord,
  onCopyLyrics,
  onClose,
}) => {
  const canCopy = Boolean(
    lyrics?.plainLyrics || (Array.isArray(lyrics?.lines) && lyrics.lines.length > 0)
  );

  return (
    <div
      ref={menuRef}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="absolute top-11 right-0 z-50 w-[min(19rem,calc(100vw-2rem))] p-4 rounded-2xl rb-dock bg-[#141416]/95 border border-white/20 shadow-[0_20px_50px_rgba(0,0,0,0.85)] space-y-4"
    >
      <div className="flex items-center justify-between border-b border-white/10 pb-2">
        <span className="text-xs font-bold text-white uppercase tracking-wider">Lyrics Settings</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="min-w-[24px] min-h-[24px] text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Close lyrics settings"
        >
          <MdClose size={18} />
        </button>
      </div>

      {/* Lyrics Provider Selector */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-gray-300">
          <span>Lyrics Provider</span>
          {lyrics?.source && (
            <span className="text-[10px] text-primary font-mono font-semibold truncate max-w-[130px]">
              {lyrics.source}
            </span>
          )}
        </div>
        <select
          aria-label="Lyrics provider"
          value={preferredProvider}
          onChange={(e) => onChangeProvider(e.target.value)}
          className="w-full p-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white focus:outline-none focus:border-primary cursor-pointer font-sans"
        >
          {AVAILABLE_PROVIDERS.map((p) => (
            <option key={p.id} value={p.id} className="bg-[#18181B] text-white">
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Font Size Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-gray-300">
          <span>Text Size</span>
          <span className="font-semibold text-primary tabular-nums">{Math.round(fontScale * 100)}%</span>
        </div>
        <input
          type="range"
          aria-label="Lyrics text size"
          min="0.75"
          max="1.6"
          step="0.05"
          value={fontScale}
          onChange={(e) => onScaleChange(parseFloat(e.target.value))}
          className="w-full accent-primary h-2 bg-white/10 rounded-lg cursor-pointer"
        />
      </div>

      {/* Text Alignment */}
      {onAlignmentChange && (
        <div className="space-y-1.5">
          <span className="text-xs text-gray-300 block">Alignment</span>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              aria-pressed={lyricsAlignment === 'default'}
              onClick={() => onAlignmentChange('default')}
              className={`rb-pressable min-h-[30px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer ${
                lyricsAlignment === 'default'
                  ? 'bg-primary/20 border-primary/50 text-primary'
                  : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <MdDevices size={14} />
              <span>Default</span>
            </button>
            <button
              type="button"
              aria-pressed={lyricsAlignment === 'left'}
              onClick={() => onAlignmentChange('left')}
              className={`rb-pressable min-h-[30px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer ${
                lyricsAlignment === 'left'
                  ? 'bg-primary/20 border-primary/50 text-primary'
                  : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <MdFormatAlignLeft size={14} />
              <span>Left</span>
            </button>
            <button
              type="button"
              aria-pressed={lyricsAlignment === 'center'}
              onClick={() => onAlignmentChange('center')}
              className={`rb-pressable min-h-[30px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer ${
                lyricsAlignment === 'center'
                  ? 'bg-primary/20 border-primary/50 text-primary'
                  : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <MdFormatAlignCenter size={14} />
              <span>Center</span>
            </button>
          </div>
        </div>
      )}

      {/* Per-Track Sync Offset Slider + Quick Nudge Buttons */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-gray-300">
          <div>
            <span>Sync Offset</span>
            <span className="block text-[10px] text-white/50">Saved for this song</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-primary tabular-nums">
              {syncOffsetMs > 0 ? `+${syncOffsetMs}` : syncOffsetMs} ms
            </span>
            {syncOffsetMs !== 0 && (
              <button
                type="button"
                onClick={() => onOffsetChange(0)}
                className="min-h-[24px] text-[10px] text-gray-300 hover:text-white underline cursor-pointer px-1"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <input
          type="range"
          aria-label="Per-track sync offset in milliseconds"
          aria-valuetext={`${syncOffsetMs} milliseconds`}
          min="-10000"
          max="10000"
          step="50"
          value={syncOffsetMs}
          onChange={(e) => onOffsetChange(parseInt(e.target.value, 10))}
          className="w-full accent-primary h-2 bg-white/10 rounded-lg cursor-pointer"
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOffsetChange(syncOffsetMs - 250)}
            className="rb-pressable flex-1 min-h-[28px] inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white cursor-pointer"
          >
            <MdRemove size={13} /> 250ms
          </button>
          <button
            type="button"
            onClick={() => onOffsetChange(syncOffsetMs + 250)}
            className="rb-pressable flex-1 min-h-[28px] inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white cursor-pointer"
          >
            <MdAdd size={13} /> 250ms
          </button>
        </div>
      </div>

      {/* Word-by-Word Toggle */}
      <div className="flex items-center justify-between text-xs text-gray-300 pt-1">
        <span>Word-by-Word Fill</span>
        <button
          type="button"
          role="switch"
          aria-checked={wordByWordMode}
          aria-label="Toggle word-by-word karaoke fill"
          onClick={onToggleWordByWord}
          className={`w-10 h-6 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
            wordByWordMode ? 'bg-primary' : 'bg-white/20'
          }`}
        >
          <span
            className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform ${
              wordByWordMode ? 'translate-x-4' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Copy Lyrics Action */}
      {canCopy && (
        <button
          type="button"
          onClick={onCopyLyrics}
          className="rb-pressable w-full min-h-[34px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors cursor-pointer border border-white/10"
        >
          <MdContentCopy size={15} />
          <span>Copy Lyrics</span>
        </button>
      )}
    </div>
  );
};

export default React.memo(LyricsSettingsPopover);
