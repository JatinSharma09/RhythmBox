import React, { useState, useEffect, useRef, useCallback } from 'react';
import audioEngine from '../services/audioEngine';
import { getLyrics } from '../services/lyricsService';
import { MdOutlineLyrics, MdFormatSize, MdSync, MdSyncDisabled } from 'react-icons/md';

const FONT_SIZES = [
  { label: 'S', name: 'Small', class: 'text-sm md:text-base leading-relaxed' },
  { label: 'M', name: 'Medium', class: 'text-base md:text-xl leading-relaxed' },
  { label: 'L', name: 'Large', class: 'text-xl md:text-2xl leading-relaxed' },
];

const LyricsView = ({ currentSong }) => {
  const [lyricsData, setLyricsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeLineIndex, setActiveLineIndex] = useState(-1);
  const [isUserScrolling, setIsUserScrolling] = useState(false);
  const [fontSizeIndex, setFontSizeIndex] = useState(() => {
    try {
      const saved = localStorage.getItem('rhythmbox_lyrics_font_size');
      return saved !== null ? parseInt(saved, 10) : 1; // Default to Medium (index 1)
    } catch {
      return 1;
    }
  });

  const scrollContainerRef = useRef(null);
  const lineRefs = useRef([]);
  const userScrollTimeoutRef = useRef(null);
  const activeLineIndexRef = useRef(-1);

  // Fetch lyrics when current song changes
  useEffect(() => {
    let isCancelled = false;

    if (!currentSong || (!currentSong.title && !currentSong.name)) {
      setLyricsData(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setActiveLineIndex(-1);
    activeLineIndexRef.current = -1;

    getLyrics(currentSong)
      .then((data) => {
        if (!isCancelled) {
          if (data && ((data.syncedLines && data.syncedLines.length > 0) || (data.plainLines && data.plainLines.length > 0))) {
            setLyricsData(data);
          } else {
            setLyricsData(null);
          }
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          console.warn('Failed to load lyrics:', err);
          setError('Could not load lyrics for this song');
          setLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [currentSong]);

  // Subscribe directly to audioEngine time updates for zero-lag highlighting
  useEffect(() => {
    if (!lyricsData || !lyricsData.isSynced || lyricsData.syncedLines.length === 0) {
      return;
    }

    const lines = lyricsData.syncedLines;

    const unsubscribe = audioEngine.subscribeTime(({ currentTime }) => {
      // Find current active line: largest time <= currentTime
      let low = 0;
      let high = lines.length - 1;
      let match = -1;

      while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        if (lines[mid].time <= currentTime + 0.2) { // 200ms lookahead for snappy feel
          match = mid;
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }

      if (match !== activeLineIndexRef.current) {
        activeLineIndexRef.current = match;
        setActiveLineIndex(match);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [lyricsData]);

  // Smooth scroll active line into view when not manually scrolling
  useEffect(() => {
    if (isUserScrolling || activeLineIndex < 0) return;

    const el = lineRefs.current[activeLineIndex];
    if (el && scrollContainerRef.current) {
      el.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeLineIndex, isUserScrolling]);

  // Handle manual scroll: override auto-scroll for 3 seconds of inactivity
  const handleUserScroll = useCallback(() => {
    setIsUserScrolling(true);
    if (userScrollTimeoutRef.current) {
      clearTimeout(userScrollTimeoutRef.current);
    }
    userScrollTimeoutRef.current = setTimeout(() => {
      setIsUserScrolling(false);
    }, 3000);
  }, []);

  // Resume auto-scroll immediately on user request
  const resumeAutoScroll = useCallback(() => {
    setIsUserScrolling(false);
    if (userScrollTimeoutRef.current) {
      clearTimeout(userScrollTimeoutRef.current);
    }
    if (activeLineIndex >= 0 && lineRefs.current[activeLineIndex]) {
      lineRefs.current[activeLineIndex].scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeLineIndex]);

  // Handle line click to seek
  const handleLineClick = useCallback((time) => {
    if (Number.isFinite(time)) {
      audioEngine.seek(time);
      resumeAutoScroll();
    }
  }, [resumeAutoScroll]);

  // Cycle font size
  const cycleFontSize = () => {
    setFontSizeIndex((prev) => {
      const next = (prev + 1) % FONT_SIZES.length;
      try {
        localStorage.setItem('rhythmbox_lyrics_font_size', next.toString());
      } catch (_e) {
        // Ignore localStorage write error
      }
      return next;
    });
  };

  const currentFont = FONT_SIZES[fontSizeIndex] || FONT_SIZES[1];

  return (
    <div className="relative flex-1 flex flex-col h-full overflow-hidden bg-black/30 md:bg-white/[0.02] border border-white/5 rounded-2xl backdrop-blur-xl">
      {/* Top Toolbar */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-white/10 bg-black/20">
        <div className="flex items-center gap-2">
          <MdOutlineLyrics className="text-primary h-5 w-5" />
          <span className="text-sm font-semibold text-white tracking-wide">Lyrics</span>
          {lyricsData?.isSynced && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-primary/20 text-primary border border-primary/30">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              Synced
            </span>
          )}
          {lyricsData && !lyricsData.isSynced && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/10 text-gray-300">
              Plain Text
            </span>
          )}
        </div>

        {/* Font Size & Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={cycleFontSize}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-gray-300 hover:text-white transition-colors"
            title={`Font size: ${currentFont.name} (Click to change)`}
            aria-label="Toggle lyrics font size"
          >
            <MdFormatSize className="h-4 w-4" />
            <span className="font-semibold">{currentFont.label}</span>
          </button>
        </div>
      </div>

      {/* Main Lyrics Content Area */}
      <div
        ref={scrollContainerRef}
        onWheel={handleUserScroll}
        onTouchMove={handleUserScroll}
        className="flex-1 overflow-y-auto px-6 py-12 custom-scrollbar relative select-none"
      >
        {/* Loading State */}
        {loading && (
          <div className="space-y-6 max-w-md mx-auto pt-8">
            {[80, 65, 90, 70, 85, 60, 75].map((width, i) => (
              <div
                key={i}
                className="h-6 rounded-md bg-white/10 animate-pulse"
                style={{ width: `${width}%` }}
              />
            ))}
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div className="flex flex-col items-center justify-center h-full text-center py-16 px-4">
            <MdOutlineLyrics className="h-12 w-12 text-white/20 mb-3" />
            <p className="text-white/70 text-base font-medium">{error}</p>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && !lyricsData && (
          <div className="flex flex-col items-center justify-center h-full text-center py-16 px-4">
            <div className="p-4 rounded-full bg-white/5 border border-white/10 mb-4">
              <MdOutlineLyrics className="h-10 w-10 text-white/30" />
            </div>
            <h4 className="text-lg font-bold text-white mb-1">No lyrics available</h4>
            <p className="text-sm text-gray-400 max-w-xs">
              We couldn't find verified lyrics for "{currentSong?.title || 'this song'}".
            </p>
          </div>
        )}

        {/* Synchronized Lyrics */}
        {!loading && lyricsData?.isSynced && (
          <div className="space-y-6 pb-24 text-center md:text-left transition-all duration-300">
            {lyricsData.syncedLines.map((line, index) => {
              const isActive = index === activeLineIndex;
              const isPast = activeLineIndex >= 0 && index < activeLineIndex;

              return (
                <p
                  key={`${index}-${line.time}`}
                  ref={(el) => (lineRefs.current[index] = el)}
                  onClick={() => handleLineClick(line.time)}
                  className={`cursor-pointer transition-all duration-300 ${currentFont.class} ${
                    isActive
                      ? 'text-white font-bold scale-[1.03] origin-left drop-shadow-[0_0_16px_rgba(255,255,255,0.45)]'
                      : isPast
                      ? 'text-white/60 hover:text-white/90'
                      : 'text-white/30 hover:text-white/70'
                  }`}
                >
                  {line.text || '♪'}
                </p>
              );
            })}
          </div>
        )}

        {/* Plain Lyrics */}
        {!loading && lyricsData && !lyricsData.isSynced && (
          <div className={`space-y-4 pb-20 text-center md:text-left text-gray-300 ${currentFont.class}`}>
            {lyricsData.plainLines.map((line, index) => (
              <p key={index} className="transition-colors hover:text-white">
                {line || <br />}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Floating Resume Auto-Scroll Pill */}
      {lyricsData?.isSynced && isUserScrolling && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 animate-fade-in">
          <button
            onClick={resumeAutoScroll}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary text-black font-semibold text-xs shadow-xl shadow-primary/20 hover:scale-105 active:scale-95 transition-all"
            aria-label="Resume auto-scroll"
          >
            <MdSync className="h-4 w-4 animate-spin" />
            <span>Sync Lyrics</span>
          </button>
        </div>
      )}

      {/* Top & Bottom Ambient Fade Overlays */}
      <div className="pointer-events-none absolute top-12 left-0 right-0 h-10 bg-gradient-to-b from-black/40 to-transparent" />
      <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-black/60 to-transparent" />
    </div>
  );
};

export default React.memo(LyricsView);
