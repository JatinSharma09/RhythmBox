import React, { useState, useEffect, useRef, useCallback } from "react";
import audioEngine from "../services/audioEngine";
import { formatDurationSpoken } from "../utils/a11y";

function formatTime(time) {
  if (isNaN(time) || time < 0) return "0:00";
  const minutes = Math.floor(time / 60);
  const seconds = Math.floor(time % 60)
    .toString()
    .padStart(2, "0");
  return `${minutes}:${seconds}`;
}

const FullScreenProgressBar = ({ className = "" }) => {
  const [duration, setDuration] = useState(() => audioEngine.duration || 0);
  const [isSeeking, setIsSeeking] = useState(false);

  const fillRef = useRef(null);
  const thumbWrapRef = useRef(null);
  const tooltipRef = useRef(null);
  const currentTextRef = useRef(null);
  const remainingTextRef = useRef(null);
  const inputRef = useRef(null);
  const seekingRef = useRef(false);
  const lastSecondRef = useRef(-1);
  const rafRef = useRef(null);
  const pendingRef = useRef({ currentTime: audioEngine.currentTime || 0, duration: audioEngine.duration || 0 });

  const paint = useCallback((curr, dur, showTooltip = false) => {
    const safeDur = dur > 0 ? dur : 0;
    const ratio = safeDur > 0 ? Math.min(1, Math.max(0, curr / safeDur)) : 0;
    const remaining = Math.max(0, safeDur - curr);

    if (fillRef.current) {
      fillRef.current.style.transform = `scaleX(${ratio})`;
    }
    if (thumbWrapRef.current) {
      const clampedPct = Math.min(99, Math.max(1, ratio * 100));
      thumbWrapRef.current.style.left = `${clampedPct}%`;
    }
    if (tooltipRef.current && showTooltip) {
      tooltipRef.current.style.left = `${Math.min(92, Math.max(8, ratio * 100))}%`;
      tooltipRef.current.textContent = formatTime(curr);
    }

    const sec = Math.floor(curr);
    if (sec !== lastSecondRef.current || showTooltip) {
      lastSecondRef.current = sec;
      if (currentTextRef.current) currentTextRef.current.textContent = formatTime(curr);
      if (remainingTextRef.current) remainingTextRef.current.textContent = `-${formatTime(remaining)}`;
    }
    if (inputRef.current && !seekingRef.current) {
      inputRef.current.value = String(curr);
      inputRef.current.setAttribute("aria-valuenow", String(Math.round(curr)));
      inputRef.current.setAttribute(
        "aria-valuetext",
        `${formatDurationSpoken(curr)} of ${formatDurationSpoken(safeDur)}`
      );
    }
  }, []);

  useEffect(() => {
    paint(audioEngine.currentTime || 0, audioEngine.duration || 0, false);

    const unsubscribe = audioEngine.subscribeTime((info) => {
      pendingRef.current = info;
      if (info.duration !== duration) {
        setDuration(info.duration || 0);
      }
      if (seekingRef.current || rafRef.current) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        if (!seekingRef.current) {
          paint(pendingRef.current.currentTime || 0, pendingRef.current.duration || 0, false);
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
  }, [duration, paint]);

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
    paint(val, duration, true);
  };

  const handleSeekEnd = (e) => {
    const newTime = parseFloat(e.target.value);
    audioEngine.seek(newTime);
    seekingRef.current = false;
    setIsSeeking(false);
    paint(newTime, duration, false);
  };

  return (
    <div className={`w-full ${className}`}>
      <div className="relative h-7 flex items-center cursor-pointer group">
        {/* Pill Track (GPU scaleX fill, zero width reflow) */}
        <div
          className={`relative w-full h-3.5 rounded-full bg-white/18 overflow-hidden transition-transform duration-[var(--dur-fast)] ease-[var(--ease-snappy)] ${
            isSeeking ? "scale-y-[1.18]" : "group-hover:scale-y-[1.1]"
          }`}
        >
          <div
            ref={fillRef}
            className="absolute inset-0 bg-white/50 origin-left"
            style={{ transform: "scaleX(0)" }}
          />
          <span
            aria-hidden="true"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-white/60"
          />
        </div>

        {/* Crisp Vertical Pill Handle */}
        <div
          ref={thumbWrapRef}
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-1.5 h-6 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.45)] transition-transform duration-[var(--dur-fast)] ease-[var(--ease-spring)] ${
            isSeeking ? "scale-x-125 scale-y-125" : "group-hover:scale-y-110"
          }`}
          style={{ left: "1%" }}
        />

        {/* Floating Scrub Timestamp Tooltip */}
        <div
          ref={tooltipRef}
          aria-hidden="true"
          className={`pointer-events-none absolute -top-8 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-black/80 border border-white/25 text-[11px] font-mono font-semibold text-white shadow-xl tabular-nums transition-[opacity,transform] duration-[var(--dur-fast)] ease-[var(--ease-snappy)] ${
            isSeeking ? "opacity-100 translate-y-0 scale-100" : "opacity-0 translate-y-1 scale-95"
          }`}
          style={{ left: "1%" }}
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
          onMouseUp={handleSeekEnd}
          onTouchEnd={handleSeekEnd}
          aria-label="Seek time slider"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration || 0)}
          aria-valuenow={Math.round(audioEngine.currentTime || 0)}
          aria-valuetext={`${formatDurationSpoken(audioEngine.currentTime || 0)} of ${formatDurationSpoken(duration || 0)}`}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer touch-pan-x"
        />
      </div>
      <div className="flex justify-between text-xs text-white/75 font-medium tabular-nums mt-1.5">
        <span ref={currentTextRef}>{formatTime(audioEngine.currentTime || 0)}</span>
        <span ref={remainingTextRef}>-{formatTime(Math.max(0, (duration || 0) - (audioEngine.currentTime || 0)))}</span>
      </div>
    </div>
  );
};

export default React.memo(FullScreenProgressBar);
