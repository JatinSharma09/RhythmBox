import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import audioEngine from '../services/audioEngine';
import useLyrics from '../hooks/useLyrics';
import useWakeLock from '../hooks/useWakeLock';
import { usePlayerState } from '../context/PlayerContext';
import { activeLineIndex, isRtlText } from '../services/lyrics/parser';
import { AVAILABLE_PROVIDERS } from '../services/lyricsProviders';
import { settingsManager, FONT_SIZE_TO_SCALE } from '../services/settingsManager';
import {
  MdOutlineLyrics,
  MdRefresh,
  MdFileUpload,
  MdClose,
  MdTune,
  MdSync,
  MdMusicNote,
  MdWbSunny,
} from 'react-icons/md';

const LyricsPanel = ({ currentSong, onClose, isCompact = false, isActiveView = true }) => {
  const { isPlaying } = usePlayerState();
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

  // Settings with localStorage & settingsManager persistence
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

  const [syncOffsetMs, setSyncOffsetMs] = useState(() => {
    try {
      const s = localStorage.getItem('rhythmbox_lyrics_offset');
      return s ? parseInt(s, 10) : 0;
    } catch {
      return 0;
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

  const { isActive: wakeLockActive, reason: wakeLockReason } = useWakeLock(
    Boolean(keepScreenAwakeLyrics && isPlaying && isActiveView)
  );

  // UI state
  const [currentLineIndex, setCurrentLineIndex] = useState(-1);
  const [hoveredLineIndex, setHoveredLineIndex] = useState(-1);
  const [isUserScrolling, setIsUserScrolling] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [pastedText, setPastedText] = useState('');

  // Refs for zero-rerender RAF audio loop and click-outside handling
  const containerRef = useRef(null);
  const lineElementsRef = useRef(new Map());
  const activeLineIndexRef = useRef(-1);
  const userScrollTimeoutRef = useRef(null);
  const rafIdRef = useRef(null);
  const syncOffsetRef = useRef(syncOffsetMs);
  syncOffsetRef.current = syncOffsetMs;

  const settingsMenuRef = useRef(null);
  const settingsBtnRef = useRef(null);

  // Reduced motion preference
  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  // Live synchronization with Settings page
  useEffect(() => {
    const unsub = settingsManager.subscribe((newSettings) => {
      if (typeof newSettings.lyricsScale === 'number' && newSettings.lyricsScale !== fontScale) {
        setFontScale(newSettings.lyricsScale);
      } else if (newSettings.lyricsFontSize) {
        const mapped = FONT_SIZE_TO_SCALE[newSettings.lyricsFontSize];
        if (mapped && mapped !== fontScale) {
          setFontScale(mapped);
        }
      }
      if (typeof newSettings.karaokeHighlight === 'boolean') {
        setWordByWordMode(newSettings.karaokeHighlight);
      }
      if (typeof newSettings.keepScreenAwakeLyrics === 'boolean') {
        setKeepScreenAwakeLyrics(newSettings.keepScreenAwakeLyrics);
      }
      if (newSettings.lyricsProvider && newSettings.lyricsProvider !== preferredProvider) {
        changeProvider(newSettings.lyricsProvider);
      }
    });

    const handleStorage = (e) => {
      if (e.key === 'rhythmbox_lyrics_scale' && e.newValue) {
        const val = parseFloat(e.newValue);
        if (!isNaN(val)) setFontScale(val);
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
  }, [fontScale, preferredProvider, changeProvider]);

  // Save settings
  const handleScaleChange = (scale) => {
    const val = Math.max(0.75, Math.min(1.6, scale));
    setFontScale(val);
    try {
      localStorage.setItem('rhythmbox_lyrics_scale', val.toString());
      settingsManager.setSetting('lyricsScale', val);
    } catch {
      // Ignore localStorage write error
    }
  };

  const handleOffsetChange = (offset) => {
    const val = Math.max(-10000, Math.min(10000, offset));
    setSyncOffsetMs(val);
    try {
      localStorage.setItem('rhythmbox_lyrics_offset', val.toString());
    } catch {
      // Ignore localStorage write error
    }
  };

  const toggleWordByWord = () => {
    setWordByWordMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('rhythmbox_lyrics_word_by_word', next.toString());
        settingsManager.setSetting('karaokeHighlight', next);
      } catch {
        // Ignore localStorage write error
      }
      return next;
    });
  };

  // Close popup when clicking outside
  useEffect(() => {
    if (!showControls) return;

    const handleClickOutside = (e) => {
      if (
        settingsMenuRef.current &&
        !settingsMenuRef.current.contains(e.target) &&
        settingsBtnRef.current &&
        !settingsBtnRef.current.contains(e.target)
      ) {
        setShowControls(false);
      }
    };

    document.addEventListener('pointerdown', handleClickOutside);
    return () => document.removeEventListener('pointerdown', handleClickOutside);
  }, [showControls]);

  // Close on Esc key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (showControls) {
          setShowControls(false);
        } else if (showUploadModal) {
          setShowUploadModal(false);
        } else if (onClose) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showControls, showUploadModal, onClose]);

  // Manual scroll override with 4s pause
  const handleUserScroll = useCallback(() => {
    setIsUserScrolling(true);
    if (userScrollTimeoutRef.current) {
      clearTimeout(userScrollTimeoutRef.current);
    }
    userScrollTimeoutRef.current = setTimeout(() => {
      setIsUserScrolling(false);
    }, 4000);
  }, []);

  // Smooth scroll container to active line
  const scrollToActiveLine = useCallback((idx) => {
    const container = containerRef.current;
    const el = lineElementsRef.current.get(idx);
    if (container && el) {
      const targetY = el.offsetTop - container.offsetTop - container.clientHeight * 0.38 + el.clientHeight / 2;
      container.scrollTo({
        top: Math.max(0, targetY),
        behavior: 'smooth',
      });
    }
  }, []);

  // Seek on line click
  const handleLineClick = useCallback((timeMs) => {
    if (Number.isFinite(timeMs)) {
      audioEngine.seek(timeMs / 1000);
      setIsUserScrolling(false);
    }
  }, []);

  // RAF loop driving zero-rerender word animations and active line detection
  useEffect(() => {
    if (!lyrics || !lyrics.isSynced || !lyrics.lines || lyrics.lines.length === 0) {
      return;
    }

    const lines = lyrics.lines;

    const tick = () => {
      const audioTimeSec = audioEngine.activeAudio ? audioEngine.activeAudio.currentTime : 0;
      const positionMs = audioTimeSec * 1000 - syncOffsetRef.current;

      const idx = activeLineIndex(lines, positionMs);

      // React only re-renders when the active line changes
      if (idx !== activeLineIndexRef.current) {
        activeLineIndexRef.current = idx;
        setCurrentLineIndex(idx);
      }

      // Word-by-word progressive wipe animation via DOM and CSS variables
      if (wordByWordMode && idx >= 0) {
        const activeLine = lines[idx];
        const lineEl = lineElementsRef.current.get(idx);

        if (lineEl && activeLine && activeLine.syllables && activeLine.syllables.length > 0) {
          const syllableElements = lineEl.querySelectorAll('[data-syllable]');
          activeLine.syllables.forEach((syl, sIdx) => {
            const sylEl = syllableElements[sIdx];
            if (sylEl) {
              const start = syl.timeMs;
              const dur = Math.max(80, syl.durationMs);
              const end = start + dur;

              let fillPercent = 0;
              if (positionMs >= end) {
                fillPercent = 100;
              } else if (positionMs <= start) {
                fillPercent = 0;
              } else {
                fillPercent = Math.min(100, Math.max(0, ((positionMs - start) / dur) * 100));
              }

              sylEl.style.setProperty('--syllable-fill', `${fillPercent}%`);
            }
          });
        }
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, [lyrics, wordByWordMode]);

  // Auto-scroll when current line changes (if user not scrolling)
  useEffect(() => {
    if (!isUserScrolling && currentLineIndex >= 0) {
      scrollToActiveLine(currentLineIndex);
    }
  }, [currentLineIndex, isUserScrolling, scrollToActiveLine]);

  // Handle file upload
  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target?.result;
        if (typeof content === 'string') {
          setCustomLyrics(content);
          setShowUploadModal(false);
        }
      };
      reader.readAsText(file);
    }
  };

  const handlePasteSubmit = () => {
    if (pastedText.trim()) {
      setCustomLyrics(pastedText.trim());
      setPastedText('');
      setShowUploadModal(false);
    }
  };

  // Virtualization windowing for songs with 100+ lines
  const linesToRender = useMemo(() => {
    if (!lyrics?.lines) return [];
    if (lyrics.lines.length < 100) return lyrics.lines.map((line, idx) => ({ line, idx }));

    const startIdx = Math.max(0, currentLineIndex - 25);
    const endIdx = Math.min(lyrics.lines.length, currentLineIndex + 35);

    return lyrics.lines.slice(startIdx, endIdx).map((line, offset) => ({
      line,
      idx: startIdx + offset,
    }));
  }, [lyrics?.lines, currentLineIndex]);

  return (
    <div className={`relative flex-1 flex flex-col h-full overflow-hidden select-none ${isCompact ? 'px-2' : ''}`}>
      {/* Top Header Bar (Apple Music Frosted Glass Capsule) */}
      <div className={`flex items-center justify-between pb-3 pt-1 border-b border-white/5 ${isCompact ? 'px-2' : 'px-4 md:px-8'}`}>
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <MdOutlineLyrics className="text-primary h-4 w-4 md:h-5 md:w-5 flex-shrink-0" />
          <span className="text-xs md:text-sm font-bold text-white tracking-wide font-display">Lyrics</span>
          {lyrics?.isSynced && (
            <span className="rb-glass-pill inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] md:text-[11px] font-semibold bg-primary/20 text-primary border border-primary/30">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              Synced {lyrics?.source ? `• ${lyrics.source}` : ''}
            </span>
          )}
          {lyrics?.isInstrumental && (
            <span className="rb-glass-pill px-2.5 py-0.5 rounded-full text-[10px] md:text-[11px] font-medium bg-purple-500/20 text-purple-300 border border-purple-500/30">
              Instrumental
            </span>
          )}
          {lyrics && !lyrics.isSynced && !lyrics.isInstrumental && (
            <span className="rb-glass-pill px-2.5 py-0.5 rounded-full text-[10px] md:text-[11px] font-medium bg-white/12 text-gray-200 border border-white/10">
              Plain Text {lyrics?.source ? `• ${lyrics.source}` : ''}
            </span>
          )}
          {wakeLockActive && (
            <span
              className="rb-glass-pill inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/10 text-white/80 border border-white/15"
              title="Screen wake lock active while lyrics are playing"
            >
              <MdWbSunny className="h-3 w-3 text-primary" aria-hidden="true" />
              Screen awake
            </span>
          )}
          {!wakeLockActive &&
            keepScreenAwakeLyrics &&
            isPlaying &&
            isActiveView &&
            wakeLockReason === 'insecure' && (
              <span
                className="rb-glass-pill inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/15 text-amber-200 border border-amber-400/25"
                title="Mobile browsers require HTTPS (e.g. Vercel preview) for Screen Wake Lock"
              >
                Awake needs HTTPS
              </span>
            )}
          {!wakeLockActive &&
            keepScreenAwakeLyrics &&
            isPlaying &&
            isActiveView &&
            wakeLockReason === 'blocked' && (
              <span
                className="rb-glass-pill inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/10 text-white/60 border border-white/15"
                title="Screen Wake Lock was blocked by Battery Saver or browser settings"
              >
                Awake blocked
              </span>
            )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 relative">
          <button
            onClick={() => refresh()}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 active:bg-white/15 text-gray-300 hover:text-white transition-colors"
            title="Refresh lyrics"
            aria-label="Refresh lyrics"
          >
            <MdRefresh className="h-4 w-4" />
          </button>
          <button
            onClick={() => setShowUploadModal(true)}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 active:bg-white/15 text-gray-300 hover:text-white transition-colors"
            title="Upload custom .lrc or paste text"
            aria-label="Upload custom lyrics"
          >
            <MdFileUpload className="h-4 w-4" />
          </button>
          <button
            ref={settingsBtnRef}
            onClick={(e) => {
              e.stopPropagation();
              setShowControls((prev) => !prev);
            }}
            className={`p-2 rounded-xl transition-colors ${
              showControls ? 'bg-primary/20 text-primary' : 'bg-white/5 hover:bg-white/10 active:bg-white/15 text-gray-300 hover:text-white'
            }`}
            title="Lyrics settings & provider"
            aria-label="Toggle settings"
          >
            <MdTune className="h-4 w-4" />
          </button>

          {/* Settings Pop-up Modal */}
          {showControls && (
            <div
              ref={settingsMenuRef}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              className="absolute top-11 right-0 z-50 w-72 md:w-80 p-4 rounded-2xl rb-dock bg-[#141416]/95 border border-white/20 shadow-[0_20px_50px_rgba(0,0,0,0.85)] space-y-4"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-xs font-bold text-white uppercase tracking-wider">Lyrics Settings</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowControls(false);
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Close settings"
                >
                  <MdClose size={20} />
                </button>
              </div>

              {/* Lyrics Provider Selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-gray-300">
                  <span>Lyrics Provider</span>
                  {lyrics?.source && (
                    <span className="text-[10px] text-primary font-mono font-semibold">Active: {lyrics.source}</span>
                  )}
                </div>
                <select
                  value={preferredProvider}
                  onChange={(e) => changeProvider(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white focus:outline-none focus:border-primary cursor-pointer font-sans"
                >
                  {AVAILABLE_PROVIDERS.map((p) => (
                    <option key={p.id} value={p.id} className="bg-[#18181B] text-white">
                      {p.name}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-gray-400">
                  Select a provider or leave on "Auto" for optimal syllable and word synchronization.
                </p>
              </div>

              {/* Font Size Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-gray-300">
                  <span>Text Size</span>
                  <span className="font-semibold text-primary">{Math.round(fontScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.75"
                  max="1.6"
                  step="0.05"
                  value={fontScale}
                  onChange={(e) => handleScaleChange(parseFloat(e.target.value))}
                  className="w-full accent-primary h-2 bg-white/10 rounded-lg cursor-pointer"
                />
              </div>

              {/* Sync Offset Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-gray-300">
                  <span>Sync Offset</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-primary">
                      {syncOffsetMs > 0 ? `+${syncOffsetMs}` : syncOffsetMs} ms
                    </span>
                    {syncOffsetMs !== 0 && (
                      <button
                        onClick={() => handleOffsetChange(0)}
                        className="text-[10px] text-gray-400 hover:text-white underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="range"
                  min="-10000"
                  max="10000"
                  step="50"
                  value={syncOffsetMs}
                  onChange={(e) => handleOffsetChange(parseInt(e.target.value, 10))}
                  className="w-full accent-primary h-2 bg-white/10 rounded-lg cursor-pointer"
                />
              </div>

              {/* Word-by-Word Toggle */}
              <div className="flex items-center justify-between text-xs text-gray-300 pt-1">
                <span>Word-by-Word Fill</span>
                <button
                  type="button"
                  onClick={toggleWordByWord}
                  className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                    wordByWordMode ? 'bg-primary' : 'bg-white/20'
                  }`}
                >
                  <div
                    className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                      wordByWordMode ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Lyrics Viewport (Scrollbar hidden, Apple Music layout) */}
      <div
        ref={containerRef}
        onWheel={handleUserScroll}
        onTouchMove={handleUserScroll}
        className={`flex-1 overflow-y-auto py-12 no-scrollbar scrollbar-none relative ${isCompact ? 'px-3' : 'px-4 md:px-8'}`}
        style={{
          fontSize: `${fontScale}rem`,
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
        }}
      >
        {/* Loading Spinner State */}
        {isLoading && showSpinner && (
          <div className="flex flex-col items-center justify-center h-full py-16 space-y-4">
            <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            <p className="text-xs text-white/50 font-medium">Looking up synchronized lyrics...</p>
          </div>
        )}

        {/* Error State with Retry Button */}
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
              onClick={() => refresh()}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors flex items-center gap-1.5"
            >
              <MdRefresh className="h-4 w-4" /> Retry
            </button>
          </div>
        )}

        {/* Empty State with Upload/Retry */}
        {status === 'empty' && (
          <div className="flex flex-col items-center justify-center h-full text-center py-16 px-4 space-y-4">
            <div className="p-4 rounded-full bg-white/5 border border-white/10 text-white/30">
              <MdMusicNote className="h-8 w-8" />
            </div>
            <div>
              <h4 className="text-base font-bold text-white">No lyrics found</h4>
              <p className="text-xs text-gray-400 max-w-xs mt-1">
                We couldn't locate synchronized lyrics for "{currentSong?.title || 'this track'}".
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => refresh()}
                className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors"
              >
                Retry
              </button>
              <button
                onClick={() => setShowUploadModal(true)}
                className="px-3.5 py-1.5 rounded-xl bg-primary text-black text-xs font-bold transition-colors hover:bg-green-400"
              >
                Add Lyrics
              </button>
            </div>
          </div>
        )}

        {/* Instrumental Track State */}
        {lyrics?.isInstrumental && (
          <div className="flex flex-col items-center justify-center h-full text-center py-20 px-4 space-y-3">
            <div className="p-4 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-400">
              <MdMusicNote className="h-8 w-8 animate-pulse" />
            </div>
            <h4 className="text-lg font-bold text-white">Instrumental Track</h4>
            <p className="text-xs text-gray-400">This song has no vocal lyrics.</p>
          </div>
        )}

        {/* Synchronized Lyrics List (Apple Music Typography & Blur) */}
        {lyrics?.isSynced && lyrics.lines && lyrics.lines.length > 0 && (
          <div className={`space-y-5 md:space-y-6 pb-28 ${isCompact ? 'text-center' : 'text-center md:text-left'}`}>
            {linesToRender.map(({ line, idx }) => {
              const isActive = idx === currentLineIndex;
              const isHovered = idx === hoveredLineIndex;

              // Apple Music style blur:
              // Non-active lines have a gentle soft blur (0.9px)
              // Active line or hovered/touched line is completely crisp (0px)!
              let blurPx = 0;
              if (!isActive && !isHovered) {
                if (!prefersReducedMotion) {
                  blurPx = 0.9;
                }
              }

              const isRtl = isRtlText(line.text);

              return (
                <div
                  key={`${idx}-${line.timeMs}`}
                  ref={(el) => {
                    if (el) lineElementsRef.current.set(idx, el);
                    else lineElementsRef.current.delete(idx);
                  }}
                  onClick={() => handleLineClick(line.timeMs)}
                  onMouseEnter={() => setHoveredLineIndex(idx)}
                  onMouseLeave={() => setHoveredLineIndex(-1)}
                  onTouchStart={() => setHoveredLineIndex(idx)}
                  onTouchEnd={() => setHoveredLineIndex(-1)}
                  dir={isRtl ? 'rtl' : 'ltr'}
                  style={{
                    fontSize: `${((isCompact ? 1.18 : 1.55) * fontScale).toFixed(2)}rem`,
                    lineHeight: 1.45,
                    filter:
                      blurPx > 0 &&
                      typeof document !== 'undefined' &&
                      document.documentElement.dataset.motionTier === 'high'
                        ? `blur(${Math.min(blurPx, 2.5)}px)`
                        : 'none',
                    transform: isActive ? 'scale(1.06)' : isHovered ? 'scale(1.02)' : 'scale(0.96)',
                    transition:
                      'opacity var(--dur-base) var(--ease-snappy), transform var(--dur-base) var(--ease-spring)',
                  }}
                  className={`cursor-pointer select-none py-1.5 md:py-2.5 origin-center ${
                    isCompact ? 'md:origin-center' : 'md:origin-left'
                  } ${
                    line.isBackground ? 'italic' : ''
                  } ${
                    isActive
                      ? 'text-white font-extrabold opacity-100 drop-shadow-[0_2px_20px_rgba(255,255,255,0.35)]'
                      : isHovered
                      ? 'text-white font-bold opacity-100'
                      : 'text-white/60 opacity-55 font-semibold hover:opacity-95'
                  }`}
                >
                  {/* Word-by-Word Mode with Progressive Background Gradient Clip */}
                  {wordByWordMode && isActive && line.syllables && line.syllables.length > 0 ? (
                    <div className="inline-flex flex-wrap">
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
                    </div>
                  ) : (
                    <span>{line.text || '♪'}</span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Plain Text Lyrics Fallback */}
        {!lyrics?.isSynced && lyrics?.plainLyrics && (
          <div className={`space-y-4 pb-24 ${isCompact ? 'text-center' : 'text-center md:text-left'} text-gray-200 leading-relaxed font-sans`}>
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
            initial={{ opacity: 0, transform: "translate3d(-50%, 12px, 0) scale(0.95)" }}
            animate={{ opacity: 1, transform: "translate3d(-50%, 0, 0) scale(1)" }}
            exit={{
              opacity: 0,
              transform: "translate3d(-50%, 10px, 0) scale(0.95)",
              transition: { duration: 0.14, ease: [0.4, 0, 1, 1] },
            }}
            transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            className="absolute bottom-5 left-1/2 z-20"
          >
            <button
              type="button"
              onClick={() => {
                setIsUserScrolling(false);
                scrollToActiveLine(currentLineIndex);
              }}
              className="rb-pressable flex items-center gap-2 px-4 py-2 rounded-full bg-primary text-black font-bold text-xs shadow-2xl cursor-pointer"
            >
              <MdSync className="h-4 w-4" />
              <span>Sync to active line</span>
            </button>
          </m.div>
        )}
      </AnimatePresence>

      {/* Upload/Paste Custom Lyrics Modal */}
      {showUploadModal && (
        <div
          onClick={() => setShowUploadModal(false)}
          className="fixed inset-0 z-50 bg-black/75 rb-modal-backdrop flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#18181B] border border-white/10 rounded-2xl p-6 max-w-md w-full space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <MdFileUpload className="text-primary h-5 w-5" />
                Add Custom Lyrics
              </h3>
              <button
                onClick={() => setShowUploadModal(false)}
                className="text-gray-400 hover:text-white p-1 rounded-lg"
              >
                <MdClose size={18} />
              </button>
            </div>

            {/* Option 1: File Upload */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-300">Upload .LRC file</label>
              <input
                type="file"
                accept=".lrc,.txt"
                onChange={handleFileUpload}
                className="w-full text-xs text-gray-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-white/10 file:text-white hover:file:bg-white/15 file:cursor-pointer cursor-pointer"
              />
            </div>

            {/* Option 2: Paste Lyrics */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-300">Or paste timestamps / lyrics</label>
              <textarea
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="[00:12.50] Paste your LRC or plain text lyrics here..."
                rows={5}
                className="w-full p-3 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-primary no-scrollbar resize-none font-mono"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowUploadModal(false)}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-gray-300"
              >
                Cancel
              </button>
              <button
                onClick={handlePasteSubmit}
                disabled={!pastedText.trim()}
                className="px-4 py-2 rounded-xl bg-primary hover:bg-green-400 text-black text-xs font-bold disabled:opacity-50 transition-colors"
              >
                Apply Lyrics
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top and Bottom Gradient Fade Overlays */}
      <div className="pointer-events-none absolute top-12 left-0 right-0 h-10 bg-gradient-to-b from-black/50 to-transparent" />
      <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-black/70 to-transparent" />
    </div>
  );
};

export default React.memo(LyricsPanel);
