import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import audioEngine from '../services/audioEngine';
import useLyrics from '../hooks/useLyrics';
import { activeLineIndex, isRtlText } from '../services/lyrics/parser';
import {
  MdOutlineLyrics,
  MdRefresh,
  MdFileUpload,
  MdSettings,
  MdClose,
  MdTune,
  MdSync,
  MdMusicNote,
  MdCheck,
} from 'react-icons/md';

const LyricsPanel = ({ currentSong, onClose, _isOpen = true }) => {
  const { status, lyrics, error, isLoading, showSpinner, refresh, setCustomLyrics } = useLyrics(currentSong);

  // Settings with localStorage persistence
  const [fontScale, setFontScale] = useState(() => {
    try {
      const s = localStorage.getItem('rhythmbox_lyrics_scale');
      return s ? parseFloat(s) : 1.0;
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

  // UI state
  const [currentLineIndex, setCurrentLineIndex] = useState(-1);
  const [isUserScrolling, setIsUserScrolling] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [pastedText, setPastedText] = useState('');

  // Refs for zero-rerender RAF audio loop
  const containerRef = useRef(null);
  const lineElementsRef = useRef(new Map());
  const activeLineIndexRef = useRef(-1);
  const userScrollTimeoutRef = useRef(null);
  const autoHideControlsTimeoutRef = useRef(null);
  const rafIdRef = useRef(null);
  const syncOffsetRef = useRef(syncOffsetMs);
  syncOffsetRef.current = syncOffsetMs;

  // Reduced motion preference
  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  // Save settings
  const handleScaleChange = (scale) => {
    const val = Math.max(0.8, Math.min(1.6, scale));
    setFontScale(val);
    try {
      localStorage.setItem('rhythmbox_lyrics_scale', val.toString());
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
      } catch {
        // Ignore localStorage write error
      }
      return next;
    });
  };

  // Close on Esc key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (showUploadModal) {
          setShowUploadModal(false);
        } else if (onClose) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, showUploadModal]);

  // Floating controls auto-hide after 5s of inactivity
  const pingControlsActivity = useCallback(() => {
    setShowControls(true);
    if (autoHideControlsTimeoutRef.current) {
      clearTimeout(autoHideControlsTimeoutRef.current);
    }
    autoHideControlsTimeoutRef.current = setTimeout(() => {
      setShowControls(false);
    }, 5000);
  }, []);

  // Manual scroll override with 4s pause
  const handleUserScroll = useCallback(() => {
    setIsUserScrolling(true);
    pingControlsActivity();
    if (userScrollTimeoutRef.current) {
      clearTimeout(userScrollTimeoutRef.current);
    }
    userScrollTimeoutRef.current = setTimeout(() => {
      setIsUserScrolling(false);
    }, 4000);
  }, [pingControlsActivity]);

  // Smooth scroll active line into view
  const scrollToActiveLine = useCallback((index) => {
    if (index < 0) return;
    const el = lineElementsRef.current.get(index);
    if (el && containerRef.current) {
      const container = containerRef.current;
      const elRect = el.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      // Keep slightly above center (approx 40% from top)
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
    <div
      onMouseMove={pingControlsActivity}
      onTouchStart={pingControlsActivity}
      className="relative flex-1 flex flex-col h-full overflow-hidden bg-black/40 md:bg-white/[0.02] border border-white/10 rounded-2xl backdrop-blur-2xl select-none"
    >
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-black/30">
        <div className="flex items-center gap-2.5">
          <MdOutlineLyrics className="text-primary h-5 w-5" />
          <span className="text-sm font-bold text-white tracking-wide font-display">Lyrics</span>
          {lyrics?.isSynced && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-primary/20 text-primary border border-primary/30">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              Synced {lyrics?.source ? `• ${lyrics.source}` : ''}
            </span>
          )}
          {lyrics?.isInstrumental && (
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-purple-500/20 text-purple-300 border border-purple-500/30">
              Instrumental
            </span>
          )}
          {lyrics && !lyrics.isSynced && !lyrics.isInstrumental && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/10 text-gray-300">
              Plain Text
            </span>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => refresh()}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white transition-colors"
            title="Refresh lyrics (bypass cache)"
            aria-label="Refresh lyrics"
          >
            <MdRefresh className="h-4 w-4" />
          </button>
          <button
            onClick={() => setShowUploadModal(true)}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white transition-colors"
            title="Upload .lrc file or paste lyrics"
            aria-label="Upload custom lyrics"
          >
            <MdFileUpload className="h-4 w-4" />
          </button>
          <button
            onClick={() => setShowControls((prev) => !prev)}
            className={`p-1.5 rounded-lg transition-colors ${
              showControls ? 'bg-primary/20 text-primary' : 'bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white'
            }`}
            title="Lyrics settings"
            aria-label="Toggle settings"
          >
            <MdTune className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Lyrics Viewport */}
      <div
        ref={containerRef}
        onWheel={handleUserScroll}
        onTouchMove={handleUserScroll}
        className="flex-1 overflow-y-auto px-6 py-20 custom-scrollbar relative"
        style={{ fontSize: `${fontScale}rem` }}
      >
        {/* Loading Spinner State (>400ms delay) */}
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
                className="px-3.5 py-1.5 rounded-xl bg-primary text-black text-xs font-bold transition-all hover:bg-green-400"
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

        {/* Synchronized Lyrics List */}
        {lyrics?.isSynced && lyrics.lines && lyrics.lines.length > 0 && (
          <div className="space-y-6 pb-24 text-center md:text-left transition-all duration-300">
            {linesToRender.map(({ line, idx }) => {
              const isActive = idx === currentLineIndex;
              const isPast = currentLineIndex >= 0 && idx < currentLineIndex;
              const distance = Math.abs(idx - currentLineIndex);

              // Upcoming lines blur grows with distance (unless reduced motion preferred)
              let blurPx = 0;
              if (!prefersReducedMotion && !isActive && !isPast && distance > 1) {
                blurPx = Math.min(distance * 0.8, 3.5);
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
                  dir={isRtl ? 'rtl' : 'ltr'}
                  style={{
                    filter: blurPx > 0 ? `blur(${blurPx}px)` : 'none',
                  }}
                  className={`cursor-pointer transition-all duration-300 leading-snug select-none ${
                    line.isBackground ? 'text-xs md:text-sm italic opacity-75' : ''
                  } ${
                    isActive
                      ? 'text-white font-extrabold scale-[1.04] origin-left drop-shadow-[0_0_24px_rgba(255,255,255,0.4)]'
                      : isPast
                      ? 'text-white/60 hover:text-white/90'
                      : 'text-white/30 hover:text-white/70'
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
                              'linear-gradient(to right, #ffffff var(--syllable-fill, 0%), rgba(255, 255, 255, 0.35) var(--syllable-fill, 0%))',
                            WebkitBackgroundClip: 'text',
                            WebkitTextFillColor: 'transparent',
                          }}
                          className={`inline-block mr-[0.28em] transition-all duration-75 ${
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
          <div className="space-y-4 pb-20 text-center md:text-left text-gray-300 leading-relaxed font-sans">
            {lyrics.plainLyrics.split(/\r?\n/).map((line, pIdx) => (
              <p key={pIdx} className="hover:text-white transition-colors">
                {line || <br />}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Floating Manual Scroll Resume Pill */}
      {lyrics?.isSynced && isUserScrolling && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20">
          <button
            onClick={() => {
              setIsUserScrolling(false);
              scrollToActiveLine(currentLineIndex);
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-primary text-black font-bold text-xs shadow-2xl hover:scale-105 active:scale-95 transition-all"
          >
            <MdSync className="h-4 w-4 animate-spin" />
            <span>Resume Auto-Scroll</span>
          </button>
        </div>
      )}

      {/* Floating Settings Panel (Auto-hides after 5s) */}
      {showControls && (
        <div className="absolute top-14 right-4 z-30 w-72 p-4 rounded-2xl bg-[#141416]/95 border border-white/15 backdrop-blur-2xl shadow-2xl space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <span className="text-xs font-bold text-white uppercase tracking-wider">Lyrics Settings</span>
            <button
              onClick={() => setShowControls(false)}
              className="text-gray-400 hover:text-white p-1"
            >
              <MdClose size={16} />
            </button>
          </div>

          {/* Font Size Slider (0.8x - 1.6x) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-gray-300">
              <span>Text Size</span>
              <span className="font-semibold text-primary">{Math.round(fontScale * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.8"
              max="1.6"
              step="0.05"
              value={fontScale}
              onChange={(e) => handleScaleChange(parseFloat(e.target.value))}
              className="w-full accent-primary h-1.5 bg-white/10 rounded-lg cursor-pointer"
            />
          </div>

          {/* Sync Offset Slider (-10000ms to +10000ms in 50ms steps) */}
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
                    className="text-[10px] text-gray-400 hover:text-white underline"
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
              className="w-full accent-primary h-1.5 bg-white/10 rounded-lg cursor-pointer"
            />
          </div>

          {/* Word-by-Word Toggle */}
          <div className="flex items-center justify-between text-xs text-gray-300 pt-1">
            <span>Word-by-Word Fill</span>
            <button
              onClick={toggleWordByWord}
              className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors ${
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

      {/* Upload .lrc / Paste Lyrics Modal */}
      {showUploadModal && (
        <div className="absolute inset-0 z-40 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#1C1C1F] border border-white/15 rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <MdFileUpload className="text-primary" /> Custom Lyrics
              </h3>
              <button
                onClick={() => setShowUploadModal(false)}
                className="text-gray-400 hover:text-white"
              >
                <MdClose size={20} />
              </button>
            </div>

            {/* Option 1: File Upload */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-300">Upload .LRC file</label>
              <input
                type="file"
                accept=".lrc,.txt"
                onChange={handleFileUpload}
                className="w-full text-xs text-gray-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-primary file:text-black hover:file:bg-green-400 cursor-pointer"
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
                className="w-full p-3 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-primary custom-scrollbar resize-none font-mono"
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
