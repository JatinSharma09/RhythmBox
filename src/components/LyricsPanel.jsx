import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import useLyrics from '../hooks/useLyrics';
import useWakeLock from '../hooks/useWakeLock';
import { usePlayerState } from '../context/PlayerContext';
import { useToast } from '../context/ToastContext';
import { isRtlText } from '../services/lyrics/parser';
import {
  settingsManager,
  FONT_SIZE_TO_SCALE,
  normalizeLyricsAlignment,
} from '../services/settingsManager';
import useLyricsSync from './lyrics/useLyricsSync';
import LyricsLine from './lyrics/LyricsLine';
import LyricsInstrumentalBreak from './lyrics/LyricsInstrumentalBreak';
import LyricsSettingsPopover from './lyrics/LyricsSettingsPopover';
import LyricsUploadModal from './lyrics/LyricsUploadModal';
import {
  MdOutlineLyrics,
  MdRefresh,
  MdFileUpload,
  MdTune,
  MdSync,
  MdMusicNote,
  MdWbSunny,
  MdOpenInFull,
  MdCloseFullscreen,
} from 'react-icons/md';

const LyricsPanel = ({
  currentSong,
  onClose,
  isCompact = false,
  isActiveView = true,
  hideHeader = false,
  settingsOpen,
  onSettingsOpenChange,
  isTheaterMode = false,
  onToggleTheaterMode,
  onUserScrollingChange,
}) => {
  const { isPlaying } = usePlayerState();
  const { addToast } = useToast();

  const {
    status,
    lyrics,
    error,
    isLoading,
    showSpinner,
    preferredProvider,
    changeProvider,
    refresh,
    setCustomLyrics,
  } = useLyrics(currentSong);

  const [fontScale, setFontScale] = useState(() => {
    try {
      const s = localStorage.getItem('rhythmbox_lyrics_scale');
      if (s) return parseFloat(s);
      const settings = settingsManager.getSettings();
      return FONT_SIZE_TO_SCALE[settings.lyricsFontSize] || 1.0;
    } catch {
      return 1.0;
    }
  });

  const [wordByWordMode, setWordByWordMode] = useState(() => {
    try {
      const s = localStorage.getItem('rhythmbox_lyrics_word_by_word');
      return s !== null ? s === 'true' : true;
    } catch {
      return true;
    }
  });

  const [keepScreenAwakeLyrics, setKeepScreenAwakeLyrics] = useState(
    () => settingsManager.getSettings().keepScreenAwakeLyrics !== false
  );

  const [lyricsAlignment, setLyricsAlignment] = useState(
    () => settingsManager.getSettings().lyricsAlignment || 'default'
  );

  const [internalShowControls, setInternalShowControls] = useState(false);
  const showControls = settingsOpen !== undefined ? settingsOpen : internalShowControls;
  const setShowControls = useCallback(
    (next) => {
      if (onSettingsOpenChange) {
        onSettingsOpenChange(typeof next === 'function' ? next(showControls) : next);
      } else {
        setInternalShowControls(next);
      }
    },
    [onSettingsOpenChange, showControls]
  );

  const [showUploadModal, setShowUploadModal] = useState(false);

  const containerRef = useRef(null);
  const lineElementsRef = useRef(new Map());
  const settingsMenuRef = useRef(null);
  const settingsBtnRef = useRef(null);

  const { isActive: wakeLockActive, reason: wakeLockReason } = useWakeLock(
    Boolean(keepScreenAwakeLyrics && isPlaying && isActiveView)
  );

  const {
    syncOffsetMs,
    updateOffset,
    currentLineIndex,
    instrumentalBreak,
    isUserScrolling,
    handleUserScroll,
    syncToActiveLine,
    handleLineClick,
  } = useLyricsSync({
    currentSong,
    lyrics,
    isPlaying,
    isActiveView,
    wordByWordMode,
    containerRef,
    lineElementsRef,
    onUserScrollingChange,
  });

  // Pre-compute RTL flags once whenever lyrics lines change
  const lineRtlFlags = useMemo(() => {
    if (!Array.isArray(lyrics?.lines)) return [];
    return lyrics.lines.map((line) => isRtlText(line.text));
  }, [lyrics?.lines]);

  // Live synchronization with Settings page
  useEffect(() => {
    const unsub = settingsManager.subscribe((newSettings) => {
      if (typeof newSettings.lyricsScale === 'number') {
        setFontScale(newSettings.lyricsScale);
      } else if (newSettings.lyricsFontSize) {
        const mapped = FONT_SIZE_TO_SCALE[newSettings.lyricsFontSize];
        if (mapped) setFontScale(mapped);
      }
      if (typeof newSettings.karaokeHighlight === 'boolean') {
        setWordByWordMode(newSettings.karaokeHighlight);
      }
      if (typeof newSettings.keepScreenAwakeLyrics === 'boolean') {
        setKeepScreenAwakeLyrics(newSettings.keepScreenAwakeLyrics);
      }
      if (newSettings.lyricsAlignment) {
        setLyricsAlignment(newSettings.lyricsAlignment);
      }
    });

    const handleStorage = (e) => {
      if (e.key === 'rhythmbox_lyrics_scale' && e.newValue) {
        const val = parseFloat(e.newValue);
        if (!Number.isNaN(val)) setFontScale(val);
      }
      if (e.key === 'rhythmbox_lyrics_word_by_word' && e.newValue !== null) {
        setWordByWordMode(e.newValue === 'true');
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => {
      unsub();
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const handleScaleChange = useCallback((scale) => {
    const val = Math.max(0.75, Math.min(1.6, scale));
    setFontScale(val);
    try {
      localStorage.setItem('rhythmbox_lyrics_scale', val.toString());
      settingsManager.setSetting('lyricsScale', val);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleAlignmentChange = useCallback((alignment) => {
    const next = normalizeLyricsAlignment(alignment);
    setLyricsAlignment(next);
    settingsManager.setSetting('lyricsAlignment', next);
  }, []);

  const toggleWordByWord = useCallback(() => {
    setWordByWordMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('rhythmbox_lyrics_word_by_word', next.toString());
        settingsManager.setSetting('karaokeHighlight', next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleCopyLyrics = useCallback(async () => {
    const text =
      lyrics?.plainLyrics ||
      (Array.isArray(lyrics?.lines) ? lyrics.lines.map((l) => l.text).join('\n') : '');
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      addToast('Lyrics copied to clipboard', 'success', 2000);
    } catch {
      addToast('Unable to copy lyrics', 'error', 2000);
    }
  }, [lyrics, addToast]);

  const registerLineRef = useCallback((idx, el) => {
    if (el) lineElementsRef.current.set(idx, el);
    else lineElementsRef.current.delete(idx);
  }, []);

  useEffect(() => {
    if (!showControls) return undefined;
    const handleClickOutside = (e) => {
      if (
        settingsMenuRef.current &&
        !settingsMenuRef.current.contains(e.target) &&
        (!settingsBtnRef.current || !settingsBtnRef.current.contains(e.target)) &&
        !e.target.closest?.('[data-lyrics-settings-trigger]')
      ) {
        setShowControls(false);
      }
    };
    document.addEventListener('pointerdown', handleClickOutside);
    return () => document.removeEventListener('pointerdown', handleClickOutside);
  }, [showControls, setShowControls]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (showControls) setShowControls(false);
        else if (showUploadModal) setShowUploadModal(false);
        else if (onClose) onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showControls, showUploadModal, onClose, setShowControls]);

  const statusBadge = lyrics?.isSynced
    ? `Synced${lyrics?.source ? ` • ${lyrics.source}` : ''}`
    : lyrics?.isInstrumental
    ? 'Instrumental'
    : lyrics
    ? `Plain${lyrics?.source ? ` • ${lyrics.source}` : ''}`
    : null;

  const awakeBadge = wakeLockActive
    ? { label: 'Awake', title: 'Screen wake lock active while lyrics are playing', tone: 'text-primary bg-white/10 border-white/15' }
    : keepScreenAwakeLyrics && isPlaying && isActiveView && wakeLockReason === 'insecure'
    ? { label: 'HTTPS req.', title: 'Open over HTTPS to keep screen awake on mobile', tone: 'text-amber-200 bg-amber-500/15 border-amber-400/25' }
    : keepScreenAwakeLyrics && isPlaying && isActiveView && wakeLockReason === 'blocked'
    ? { label: 'Blocked', title: 'Wake lock blocked by Battery Saver or browser settings', tone: 'text-white/60 bg-white/10 border-white/15' }
    : null;

  return (
    <div
      className={`relative flex-1 flex flex-col h-full overflow-hidden select-none ${
        isCompact ? 'px-2' : ''
      }`}
    >
      {/* Compact Header Bar (hidden in mobile full-bleed lyrics mode which provides its own single sticky header) */}
      {!hideHeader ? (
        <div
          className={`flex items-center justify-between gap-2 pb-3 pt-1 border-b border-white/5 flex-shrink-0 ${
            isCompact ? 'px-2' : 'px-2 md:px-4'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-nowrap overflow-hidden">
            <MdOutlineLyrics className="text-primary h-4 w-4 md:h-5 md:w-5 flex-shrink-0" />
            <span className="text-xs md:text-sm font-bold text-white tracking-wide font-display flex-shrink-0">
              Lyrics
            </span>
            {statusBadge && (
              <span
                className="rb-glass-pill inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/15 text-primary border border-primary/25 truncate max-w-[165px]"
                title={statusBadge}
              >
                {lyrics?.isSynced && <span className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />}
                <span className="truncate">{statusBadge}</span>
              </span>
            )}
            {awakeBadge && (
              <span
                title={awakeBadge.title}
                className={`rb-glass-pill inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border flex-shrink-0 ${awakeBadge.tone}`}
              >
                {wakeLockActive && <MdWbSunny className="h-3 w-3 flex-shrink-0" aria-hidden="true" />}
                <span>{awakeBadge.label}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 relative flex-shrink-0">
            {onToggleTheaterMode && (
              <button
                type="button"
                onClick={onToggleTheaterMode}
                title={isTheaterMode ? 'Exit Focus Mode' : 'Focus / Theater Mode'}
                aria-label={isTheaterMode ? 'Exit focus mode' : 'Enter focus mode'}
                className={`hidden md:inline-flex min-w-[28px] min-h-[28px] p-2 rounded-xl transition-colors cursor-pointer ${
                  isTheaterMode
                    ? 'bg-primary/20 text-primary'
                    : 'bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white'
                }`}
              >
                {isTheaterMode ? (
                  <MdCloseFullscreen className="h-4 w-4" />
                ) : (
                  <MdOpenInFull className="h-4 w-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => refresh()}
              className="min-w-[28px] min-h-[28px] p-2 rounded-xl bg-white/5 hover:bg-white/10 active:bg-white/15 text-gray-300 hover:text-white transition-colors cursor-pointer"
              title="Refresh lyrics"
              aria-label="Refresh lyrics"
            >
              <MdRefresh className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowUploadModal(true)}
              className="min-w-[28px] min-h-[28px] p-2 rounded-xl bg-white/5 hover:bg-white/10 active:bg-white/15 text-gray-300 hover:text-white transition-colors cursor-pointer"
              title="Upload custom .lrc or paste text"
              aria-label="Upload custom lyrics"
            >
              <MdFileUpload className="h-4 w-4" />
            </button>
            <button
              ref={settingsBtnRef}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowControls((prev) => !prev);
              }}
              className={`min-w-[28px] min-h-[28px] p-2 rounded-xl transition-colors cursor-pointer ${
                showControls
                  ? 'bg-primary/20 text-primary'
                  : 'bg-white/5 hover:bg-white/10 active:bg-white/15 text-gray-300 hover:text-white'
              }`}
              title="Lyrics settings & provider"
              aria-label="Toggle lyrics settings"
            >
              <MdTune className="h-4 w-4" />
            </button>

            {showControls && (
              <LyricsSettingsPopover
                menuRef={settingsMenuRef}
                lyrics={lyrics}
                preferredProvider={preferredProvider}
                onChangeProvider={changeProvider}
                fontScale={fontScale}
                onScaleChange={handleScaleChange}
                lyricsAlignment={lyricsAlignment}
                onAlignmentChange={handleAlignmentChange}
                syncOffsetMs={syncOffsetMs}
                onOffsetChange={updateOffset}
                wordByWordMode={wordByWordMode}
                onToggleWordByWord={toggleWordByWord}
                onCopyLyrics={handleCopyLyrics}
                onClose={() => setShowControls(false)}
              />
            )}
          </div>
        </div>
      ) : (
        showControls && (
          <div className="absolute top-0 right-4 z-50">
            <LyricsSettingsPopover
              menuRef={settingsMenuRef}
              lyrics={lyrics}
              preferredProvider={preferredProvider}
              onChangeProvider={changeProvider}
              fontScale={fontScale}
              onScaleChange={handleScaleChange}
              lyricsAlignment={lyricsAlignment}
              onAlignmentChange={handleAlignmentChange}
              syncOffsetMs={syncOffsetMs}
              onOffsetChange={updateOffset}
              wordByWordMode={wordByWordMode}
              onToggleWordByWord={toggleWordByWord}
              onCopyLyrics={handleCopyLyrics}
              onClose={() => setShowControls(false)}
            />
          </div>
        )
      )}

      {/* Main Lyrics Viewport with CSS optical edge fade (full list + content-visibility: auto) */}
      <div
        ref={containerRef}
        onWheel={handleUserScroll}
        onTouchMove={handleUserScroll}
        className={`flex-1 overflow-y-auto py-12 rb-lyrics-mask no-scrollbar scrollbar-none relative ${
          isCompact ? 'px-3' : 'px-5 md:px-6'
        }`}
        style={{
          fontSize: `${fontScale}rem`,
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
        }}
      >
        {isLoading && showSpinner && (
          <div className="flex flex-col items-center justify-center h-full py-16 space-y-4">
            <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            <p className="text-xs text-white/60 font-medium">Looking up synchronized lyrics...</p>
          </div>
        )}

        {status === 'error' && (
          <div className="flex flex-col items-center justify-center h-full text-center py-16 px-4 space-y-4">
            <div className="p-4 rounded-full bg-red-500/10 border border-red-500/20 text-red-400">
              <MdOutlineLyrics className="h-8 w-8" />
            </div>
            <div>
              <p className="text-white text-base font-semibold">{error || 'Failed to load lyrics'}</p>
              <p className="text-xs text-gray-400 mt-1">Check your connection or try refreshing.</p>
            </div>
            <button
              type="button"
              onClick={() => refresh()}
              className="min-h-[32px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <MdRefresh className="h-4 w-4" /> Retry
            </button>
          </div>
        )}

        {status === 'empty' && (
          <div className="flex flex-col items-center justify-center h-full text-center py-16 px-4 space-y-4">
            <div className="p-4 rounded-full bg-white/5 border border-white/10 text-white/30">
              <MdMusicNote className="h-8 w-8" />
            </div>
            <div>
              <h4 className="text-base font-bold text-white">No lyrics found</h4>
              <p className="text-xs text-gray-400 max-w-xs mt-1">
                We couldn&apos;t locate synchronized lyrics for &ldquo;{currentSong?.title || 'this track'}&rdquo;.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => refresh()}
                className="min-h-[32px] px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => setShowUploadModal(true)}
                className="min-h-[32px] px-3.5 py-1.5 rounded-xl bg-primary text-black text-xs font-bold transition-colors hover:bg-green-400 cursor-pointer"
              >
                Add Lyrics
              </button>
            </div>
          </div>
        )}

        {lyrics?.isInstrumental && (
          <div className="flex flex-col items-center justify-center h-full text-center py-20 px-4 space-y-3">
            <div className="p-4 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-400">
              <MdMusicNote className="h-8 w-8" />
            </div>
            <h4 className="text-lg font-bold text-white">Instrumental Track</h4>
            <p className="text-xs text-gray-400">This song has no vocal lyrics.</p>
          </div>
        )}

        {lyrics?.isSynced && Array.isArray(lyrics.lines) && lyrics.lines.length > 0 && (
          <div
            className={`space-y-5 md:space-y-6 pb-28 ${
              lyricsAlignment === 'center'
                ? 'text-center'
                : lyricsAlignment === 'left'
                ? 'text-left'
                : isCompact || hideHeader
                ? 'text-center'
                : 'text-center md:text-left'
            }`}
          >
            {instrumentalBreak?.type === 'intro' && (
              <LyricsInstrumentalBreak
                instrumentalBreak={instrumentalBreak}
                align={
                  lyricsAlignment === 'default' && (isCompact || hideHeader)
                    ? 'center'
                    : lyricsAlignment
                }
              />
            )}

            {lyrics.lines.map((line, idx) => (
              <React.Fragment key={`${idx}-${line.timeMs}`}>
                <LyricsLine
                  line={line}
                  idx={idx}
                  isActive={idx === currentLineIndex}
                  isRtl={Boolean(lineRtlFlags[idx])}
                  isCompact={isCompact || hideHeader}
                  alignment={lyricsAlignment}
                  fontScale={fontScale}
                  wordByWordMode={wordByWordMode}
                  onLineClick={handleLineClick}
                  registerLineRef={registerLineRef}
                />
                {instrumentalBreak?.type === 'interlude' && idx === currentLineIndex && (
                  <LyricsInstrumentalBreak
                    instrumentalBreak={instrumentalBreak}
                    align={
                      lyricsAlignment === 'default' && (isCompact || hideHeader)
                        ? 'center'
                        : lyricsAlignment
                    }
                  />
                )}
              </React.Fragment>
            ))}
          </div>
        )}

        {!lyrics?.isSynced && lyrics?.plainLyrics && (
          <div
            className={`space-y-4 pb-24 ${
              lyricsAlignment === 'center'
                ? 'text-center'
                : lyricsAlignment === 'left'
                ? 'text-left'
                : isCompact || hideHeader
                ? 'text-center'
                : 'text-center md:text-left'
            } text-gray-200 leading-relaxed font-sans font-semibold`}
          >
            {lyrics.plainLyrics.split(/\r?\n/).map((line, pIdx) => (
              <p
                key={pIdx}
                style={{ fontSize: `${(1.2 * fontScale).toFixed(2)}rem`, lineHeight: 1.5 }}
                className="hover:text-white transition-colors"
              >
                {line || <br />}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Floating Manual Scroll Resume Pill */}
      <AnimatePresence>
        {lyrics?.isSynced && isUserScrolling && (
          <m.div
            initial={{ opacity: 0, transform: 'translate3d(-50%, 12px, 0) scale(0.95)' }}
            animate={{ opacity: 1, transform: 'translate3d(-50%, 0, 0) scale(1)' }}
            exit={{
              opacity: 0,
              transform: 'translate3d(-50%, 10px, 0) scale(0.95)',
              transition: { duration: 0.14, ease: [0.4, 0, 1, 1] },
            }}
            transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            className="absolute bottom-5 left-1/2 z-20"
          >
            <button
              type="button"
              onClick={syncToActiveLine}
              className="rb-pressable min-h-[32px] flex items-center gap-2 px-4 py-2 rounded-full bg-primary text-black font-bold text-xs shadow-2xl cursor-pointer"
            >
              <MdSync className="h-4 w-4" />
              <span>Sync to active line</span>
            </button>
          </m.div>
        )}
      </AnimatePresence>

      <LyricsUploadModal
        isOpen={showUploadModal}
        onApply={setCustomLyrics}
        onClose={() => setShowUploadModal(false)}
      />
    </div>
  );
};

export default React.memo(LyricsPanel);
