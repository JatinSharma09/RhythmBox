import React, { useState, useEffect, useRef, useCallback, useId } from 'react';
import audioEngine from '../services/audioEngine';
import { settingsManager } from '../services/settingsManager';
import { formatDurationSpoken } from '../utils/a11y';

function formatTime(time) {
  if (isNaN(time) || time < 0) return '0:00';
  const minutes = Math.floor(time / 60);
  const seconds = Math.floor(time % 60)
    .toString()
    .padStart(2, '0');
  return `${minutes}:${seconds}`;
}

const VARIANT_CONFIG = {
  dock: {
    hitHeight: 'h-7',
    trackHeight: 'h-2',
    glassTrackHeight: 'h-2.5',
    thumbClass: 'w-[4px] h-5 bg-primary shadow-[0_0_8px_rgba(0,0,0,0.24)]',
    glassThumbClass: 'w-[4px] h-5 bg-primary shadow-[0_0_8px_rgba(0,0,0,0.22)]',
    activeClass: 'bg-primary',
    glassActiveClass: 'bg-primary/90',
    inactiveClass: 'bg-tint-hover',
    glassInactiveClass: 'bg-tint-hover shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]',
    waveColorClass: 'text-primary',
    waveStroke: 3.2,
    stopDotClass: 'w-1.5 h-1.5 bg-primary/70 right-0.5',
    gapHalfPx: 7,
    timeLayout: 'inline',
    tooltipClass: 'bg-elevated border border-line-strong text-ink -top-8',
    focusRingClass: 'has-[:focus-visible]:ring-primary',
  },
  fullscreen: {
    hitHeight: 'h-8',
    trackHeight: 'h-3',
    glassTrackHeight: 'h-3.5',
    thumbClass: 'w-[5px] h-7 bg-white shadow-[0_0_12px_rgba(255,255,255,0.45)]',
    glassThumbClass: 'w-[5px] h-6.5 bg-white shadow-[0_0_12px_rgba(255,255,255,0.45)]',
    activeClass: 'bg-white',
    glassActiveClass: 'bg-white/75',
    inactiveClass: 'bg-white/24',
    glassInactiveClass: 'bg-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]',
    waveColorClass: 'text-white',
    waveStroke: 3.8,
    stopDotClass: 'w-1.5 h-1.5 bg-white/80 right-1',
    gapHalfPx: 8.5,
    timeLayout: 'stacked',
    tooltipClass: 'bg-black/85 border border-white/20 text-white -top-9',
    focusRingClass: 'has-[:focus-visible]:ring-white',
  },
  compact: {
    hitHeight: 'h-7',
    trackHeight: 'h-2',
    glassTrackHeight: 'h-2.5',
    thumbClass: 'w-[4px] h-5.5 bg-white shadow-[0_0_10px_rgba(255,255,255,0.4)]',
    glassThumbClass: 'w-[4px] h-5 bg-white shadow-[0_0_10px_rgba(255,255,255,0.4)]',
    activeClass: 'bg-white',
    glassActiveClass: 'bg-white/75',
    inactiveClass: 'bg-white/24',
    glassInactiveClass: 'bg-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]',
    waveColorClass: 'text-white',
    waveStroke: 3,
    stopDotClass: 'w-1 h-1 bg-white/75 right-0.5',
    gapHalfPx: 6.5,
    timeLayout: 'stacked-compact',
    tooltipClass: 'bg-black/85 border border-white/20 text-white -top-8',
    focusRingClass: 'has-[:focus-visible]:ring-white',
  },
};

/**
 * Shared performance-optimized Progress Bar supporting 3 user-selectable styles:
 * - `m3-split` (default): Material 3 Linear Split-Track with gap + vertical pill thumb + end stop dot
 * - `m3-wavy`: Material 3 Expressive Wavy (GPU-scrolling SVG sine wave while playing, flattens on pause/Lite)
 * - `glass-pill`: Apple Music–style continuous rounded pill fill with subtle glass sheen
 * Keeps `edge` slim on the mobile mini-bar regardless of selected style.
 */
const MaterialProgressBar = ({ variant = 'dock', className = '' }) => {
  const isEdge = variant === 'edge';
  const cfg = VARIANT_CONFIG[variant] || VARIANT_CONFIG.dock;
  const patternId = `rb-wave-${useId().replace(/:/g, '')}`;

  const [duration, setDuration] = useState(() => audioEngine.duration || 0);
  const [isSeeking, setIsSeeking] = useState(false);
  const [isPlaying, setIsPlaying] = useState(() => Boolean(audioEngine.isPlaying));
  const [isTabHidden, setIsTabHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );
  const [barStyle, setBarStyle] = useState(
    () => settingsManager.getSettings().progressBarStyle || 'm3-split'
  );

  const isWavy = !isEdge && barStyle === 'm3-wavy';
  const isGlassPill = !isEdge && barStyle === 'glass-pill';
  const isSplit = !isGlassPill; // both m3-split and m3-wavy use the split gap + stop dot

  const trackRef = useRef(null);
  const trackWidthRef = useRef(0);
  const activeBarRef = useRef(null);
  const inactiveBarRef = useRef(null);
  const edgeFillRef = useRef(null);
  const thumbRef = useRef(null);
  const stopDotRef = useRef(null);
  const tooltipRef = useRef(null);
  const currentTextRef = useRef(null);
  const endTextRef = useRef(null);
  const inputRef = useRef(null);
  const seekingRef = useRef(false);
  const durationRef = useRef(audioEngine.duration || 0);
  const lastSecondRef = useRef(-1);
  const rafRef = useRef(null);
  const pendingRef = useRef({
    currentTime: audioEngine.currentTime || 0,
    duration: audioEngine.duration || 0,
  });

  useEffect(() => {
    if (isEdge) return undefined;
    return settingsManager.subscribe((s) => {
      setBarStyle(s.progressBarStyle || 'm3-split');
    });
  }, [isEdge]);

  useEffect(() => {
    if (isEdge || typeof audioEngine.subscribeState !== 'function') return undefined;
    return audioEngine.subscribeState((state) => {
      setIsPlaying(Boolean(state?.isPlaying));
    });
  }, [isEdge]);

  useEffect(() => {
    if (isEdge || typeof document === 'undefined') return undefined;
    const onVis = () => setIsTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [isEdge]);

  const paint = useCallback(
    (curr, dur, showTooltip = false) => {
      const safeDur = dur > 0 ? dur : 0;
      const ratio = safeDur > 0 ? Math.min(1, Math.max(0, curr / safeDur)) : 0;

      if (isEdge) {
        if (edgeFillRef.current) {
          edgeFillRef.current.style.transform = `scaleX(${ratio})`;
        }
        return;
      }

      const trackW = trackWidthRef.current || trackRef.current?.clientWidth || 0;
      if (trackW > 0) {
        trackWidthRef.current = trackW;
        const thumbX = Math.min(trackW - 2, Math.max(2, ratio * trackW));

        if (isGlassPill) {
          if (activeBarRef.current) {
            if (ratio <= 0.001) {
              activeBarRef.current.style.opacity = '0';
            } else {
              activeBarRef.current.style.opacity = '1';
              const rightClip = Math.max(0, trackW - thumbX);
              activeBarRef.current.style.clipPath = `inset(0 ${rightClip.toFixed(1)}px 0 0 round 9999px)`;
            }
          }
          if (inactiveBarRef.current) {
            inactiveBarRef.current.style.opacity = '1';
            inactiveBarRef.current.style.clipPath = 'none';
          }
          if (stopDotRef.current) {
            stopDotRef.current.style.opacity = '0';
          }
        } else {
          const gapHalf = cfg.gapHalfPx;

          // Active left segment clipped before the thumb gap
          if (activeBarRef.current) {
            const activeEndPx = thumbX - gapHalf;
            if (activeEndPx <= 1) {
              activeBarRef.current.style.opacity = '0';
            } else {
              activeBarRef.current.style.opacity = '1';
              const rightClip = Math.max(0, trackW - activeEndPx);
              activeBarRef.current.style.clipPath = isWavy
                ? `inset(-6px ${rightClip.toFixed(1)}px -6px 0)`
                : `inset(0 ${rightClip.toFixed(1)}px 0 0 round 9999px)`;
            }
          }

          // Inactive right pill segment clipped after the thumb gap
          if (inactiveBarRef.current) {
            const inactiveStartPx = thumbX + gapHalf;
            if (inactiveStartPx >= trackW - 1) {
              inactiveBarRef.current.style.opacity = '0';
            } else {
              inactiveBarRef.current.style.opacity = '1';
              inactiveBarRef.current.style.clipPath = `inset(0 0 0 ${inactiveStartPx.toFixed(1)}px round 9999px)`;
            }
          }

          // Stop dot hides cleanly once the thumb approaches the far right cap
          if (stopDotRef.current) {
            stopDotRef.current.style.opacity = trackW - thumbX <= 18 ? '0' : '1';
          }
        }

        // GPU-translated vertical pill thumb
        if (thumbRef.current) {
          thumbRef.current.style.transform = `translate3d(${thumbX.toFixed(1)}px, -50%, 0) translateX(-50%)`;
        }

        // Floating scrub timestamp tooltip
        if (tooltipRef.current && showTooltip) {
          const tooltipX = Math.min(trackW - 24, Math.max(24, thumbX));
          tooltipRef.current.style.transform = `translate3d(${tooltipX.toFixed(1)}px, 0, 0) translateX(-50%)`;
          tooltipRef.current.textContent = formatTime(curr);
        }
      }

      const sec = Math.floor(curr);
      if (sec !== lastSecondRef.current || showTooltip) {
        lastSecondRef.current = sec;
        if (currentTextRef.current) {
          currentTextRef.current.textContent = formatTime(curr);
        }
        if (endTextRef.current && cfg.timeLayout !== 'inline') {
          endTextRef.current.textContent = `-${formatTime(Math.max(0, safeDur - curr))}`;
        }
      }

      if (inputRef.current && !seekingRef.current) {
        inputRef.current.value = String(curr);
        inputRef.current.setAttribute('aria-valuenow', String(Math.round(curr)));
        inputRef.current.setAttribute(
          'aria-valuetext',
          `${formatDurationSpoken(curr)} of ${formatDurationSpoken(safeDur)}`
        );
      }
    },
    [isEdge, isGlassPill, isWavy, cfg.gapHalfPx, cfg.timeLayout]
  );

  // Re-paint immediately when the user switches style in Settings
  useEffect(() => {
    if (isEdge) return;
    paint(pendingRef.current.currentTime || 0, durationRef.current || 0, seekingRef.current);
  }, [barStyle, isEdge, paint]);

  // Cache track width via ResizeObserver (zero per-frame layout reads)
  useEffect(() => {
    if (isEdge) return undefined;
    const trackEl = trackRef.current;
    if (!trackEl || typeof ResizeObserver === 'undefined') return undefined;

    trackWidthRef.current = trackEl.clientWidth || 0;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        trackWidthRef.current = entry.contentRect.width || trackEl.clientWidth || 0;
      }
      paint(pendingRef.current.currentTime || 0, durationRef.current || 0, seekingRef.current);
    });
    observer.observe(trackEl);
    return () => observer.disconnect();
  }, [isEdge, paint]);

  // Subscribe once on mount using durationRef
  useEffect(() => {
    paint(audioEngine.currentTime || 0, audioEngine.duration || 0, false);

    const unsubscribe = audioEngine.subscribeTime((info) => {
      pendingRef.current = info;
      const nextDur = info.duration || 0;
      if (nextDur !== durationRef.current) {
        durationRef.current = nextDur;
        if (!isEdge) setDuration(nextDur);
      }
      if (seekingRef.current || rafRef.current) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        if (!seekingRef.current) {
          paint(pendingRef.current.currentTime || 0, durationRef.current || 0, false);
        }
      });
    });

    return () => {
      unsubscribe();
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isEdge, paint]);

  const handleSeekStart = () => {
    seekingRef.current = true;
    setIsSeeking(true);
  };

  const handleSeekChange = (e) => {
    const val = parseFloat(e.target.value);
    if (!seekingRef.current) {
      seekingRef.current = true;
      setIsSeeking(true);
    }
    pendingRef.current = { ...pendingRef.current, currentTime: val };
    paint(val, durationRef.current, true);
  };

  const handleSeekEnd = (e) => {
    if (!seekingRef.current) return;
    const newTime = parseFloat(e.target.value);
    seekingRef.current = false;
    setIsSeeking(false);
    audioEngine.seek(newTime);
    paint(newTime, durationRef.current, false);
  };

  if (isEdge) {
    return (
      <div className={`relative w-full h-[4px] bg-tint-hover overflow-hidden ${className}`}>
        <div
          ref={edgeFillRef}
          className="h-full w-full bg-primary rounded-full origin-left"
          style={{ transform: 'scaleX(0)' }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-0.5 top-1/2 -translate-y-1/2 w-[4px] h-[4px] rounded-full bg-primary/70"
        />
      </div>
    );
  }

  const sliderNode = (
    <div
      ref={trackRef}
      className={`relative flex-1 ${cfg.hitHeight} min-h-[24px] flex items-center cursor-pointer group rounded-full has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-transparent ${cfg.focusRingClass}`}
    >
      {/* Track Layers */}
      <div
        className={`relative w-full ${
          isGlassPill ? cfg.glassTrackHeight : cfg.trackHeight
        } pointer-events-none`}
      >
        <div
          ref={inactiveBarRef}
          className={`absolute inset-0 rounded-full ${
            isGlassPill ? cfg.glassInactiveClass : cfg.inactiveClass
          } transition-opacity duration-[var(--dur-instant)]`}
          style={{ clipPath: isGlassPill ? 'none' : 'inset(0 0 0 8px round 9999px)' }}
        />

        {isWavy ? (
          <div
            ref={activeBarRef}
            className="absolute inset-0 transition-opacity duration-[var(--dur-instant)]"
            style={{ opacity: 0, clipPath: 'inset(-6px 100% -6px 0)' }}
          >
            {/* GPU-scrolling SVG sine wave while playing; fades to flat bar on pause or Lite tier */}
            <svg
              aria-hidden="true"
              style={{ marginTop: '-8px' }}
              className={`rb-wave-svg rb-wave-scroll absolute left-0 top-1/2 h-4 w-[calc(100%+28px)] max-w-none transition-opacity duration-[var(--dur-base)] ${
                cfg.waveColorClass
              } ${!isPlaying || isTabHidden ? 'rb-wave-paused opacity-0' : 'opacity-100'}`}
            >
              <defs>
                <pattern id={patternId} width="28" height="16" patternUnits="userSpaceOnUse">
                  <path
                    d="M0 8 Q 7 2, 14 8 T 28 8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={cfg.waveStroke}
                    strokeLinecap="round"
                  />
                </pattern>
              </defs>
              <rect width="100%" height="16" fill={`url(#${patternId})`} />
            </svg>
            <div
              className={`rb-wave-fallback absolute inset-0 rounded-full ${cfg.activeClass} transition-opacity duration-[var(--dur-base)] ${
                isPlaying && !isTabHidden ? 'opacity-0' : 'opacity-100'
              }`}
            />
          </div>
        ) : (
          <div
            ref={activeBarRef}
            className={`absolute inset-0 rounded-full ${
              isGlassPill ? cfg.glassActiveClass : cfg.activeClass
            } transition-opacity duration-[var(--dur-instant)]`}
            style={{ opacity: 0, clipPath: 'inset(0 100% 0 0 round 9999px)' }}
          />
        )}

        {isSplit && (
          <span
            ref={stopDotRef}
            aria-hidden="true"
            className={`absolute top-1/2 -translate-y-1/2 rounded-full transition-opacity duration-[var(--dur-fast)] ${cfg.stopDotClass}`}
          />
        )}
      </div>

      {/* Vertical Pill Handle (outer div drives compositor translate3d; inner span handles hover/seek scale) */}
      <div
        ref={thumbRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-1/2"
        style={{ transform: 'translate3d(2px, -50%, 0) translateX(-50%)' }}
      >
        <span
          className={`block rounded-full transition-[transform,opacity] duration-[var(--dur-fast)] ease-[var(--ease-snappy)] ${
            isGlassPill ? cfg.glassThumbClass : cfg.thumbClass
          } ${
            isSeeking
              ? 'scale-x-[1.3] scale-y-[1.08] opacity-100'
              : isGlassPill && variant === 'dock'
              ? 'opacity-0 group-hover:opacity-100 group-hover:scale-x-[1.15]'
              : 'opacity-95 group-hover:scale-x-[1.15]'
          }`}
        />
      </div>

      {/* Floating Scrub Timestamp Tooltip */}
      <div
        ref={tooltipRef}
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold shadow-xl tabular-nums transition-opacity duration-[var(--dur-fast)] ease-[var(--ease-snappy)] ${
          cfg.tooltipClass
        } ${isSeeking ? 'opacity-100' : 'opacity-0'}`}
        style={{ transform: 'translate3d(24px, 0, 0) translateX(-50%)' }}
      >
        0:00
      </div>

      <input
        ref={inputRef}
        type="range"
        min="0"
        max={duration || 0}
        step="0.1"
        defaultValue={audioEngine.currentTime || 0}
        onPointerDown={handleSeekStart}
        onChange={handleSeekChange}
        onPointerUp={handleSeekEnd}
        onPointerCancel={handleSeekEnd}
        aria-label="Seek time slider"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration || 0)}
        aria-valuenow={Math.round(audioEngine.currentTime || 0)}
        aria-valuetext={`${formatDurationSpoken(audioEngine.currentTime || 0)} of ${formatDurationSpoken(duration || 0)}`}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer touch-pan-x"
      />
    </div>
  );

  if (cfg.timeLayout === 'inline') {
    return (
      <div className={`flex items-center gap-3 w-full ${className}`}>
        <span
          ref={currentTextRef}
          className="text-[11px] text-ink-muted font-medium tabular-nums w-9 text-right select-none"
        >
          {formatTime(audioEngine.currentTime || 0)}
        </span>
        {sliderNode}
        <span
          ref={endTextRef}
          className="text-[11px] text-ink-muted font-medium tabular-nums w-9 select-none"
        >
          {formatTime(duration)}
        </span>
      </div>
    );
  }

  return (
    <div className={`w-full ${className}`}>
      {sliderNode}
      <div
        className={`flex justify-between ${
          cfg.timeLayout === 'stacked-compact' ? 'text-[10px] mt-0.5' : 'text-xs mt-1.5'
        } text-white/75 font-medium tabular-nums`}
      >
        <span ref={currentTextRef}>{formatTime(audioEngine.currentTime || 0)}</span>
        <span ref={endTextRef}>
          -{formatTime(Math.max(0, (duration || 0) - (audioEngine.currentTime || 0)))}
        </span>
      </div>
    </div>
  );
};

export default React.memo(MaterialProgressBar);
