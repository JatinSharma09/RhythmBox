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

const PlayerProgressBar = ({ className = "", edgeOnly = false }) => {
  const [duration, setDuration] = useState(() => audioEngine.duration || 0);
  const [isSeeking, setIsSeeking] = useState(false);

  const fillRef = useRef(null);
  const thumbRef = useRef(null);
  const tooltipRef = useRef(null);
  const currentTextRef = useRef(null);
  const inputRef = useRef(null);
  const seekingRef = useRef(false);
  const lastSecondRef = useRef(-1);
  const rafRef = useRef(null);
  const pendingRef = useRef({ currentTime: audioEngine.currentTime || 0, duration: audioEngine.duration || 0 });

  const paint = useCallback((curr, dur, showTooltip = false) => {
    const safeDur = dur > 0 ? dur : 0;
    const ratio = safeDur > 0 ? Math.min(1, Math.max(0, curr / safeDur)) : 0;

    if (fillRef.current) {
      fillRef.current.style.transform = `scaleX(${ratio})`;
    }
    if (thumbRef.current) {
      thumbRef.current.style.left = `${ratio * 100}%`;
    }
    if (tooltipRef.current && showTooltip) {
      tooltipRef.current.style.left = `${Math.min(94, Math.max(6, ratio * 100))}%`;
      tooltipRef.current.textContent = formatTime(curr);
    }

    const sec = Math.floor(curr);
    if (currentTextRef.current && sec !== lastSecondRef.current) {
      lastSecondRef.current = sec;
      currentTextRef.current.textContent = formatTime(curr);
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

  if (edgeOnly) {
    return (
      <div className={`w-full h-[2.5px] bg-tint overflow-hidden ${className}`}>
        <div
          ref={fillRef}
          className="h-full w-full bg-primary origin-left"
          style={{ transform: "scaleX(0)" }}
        />
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-3 w-full group ${className}`}>
      <span
        ref={currentTextRef}
        className="text-[11px] text-ink-muted font-medium tabular-nums w-9 text-right select-none"
      >
        {formatTime(audioEngine.currentTime || 0)}
      </span>
      <div className="relative flex-1 h-5 flex items-center cursor-pointer">
        {/* Track (compositor scaleY on fine hover, zero height reflow) */}
        <div className="relative w-full h-1.5 bg-tint-hover rounded-full overflow-hidden transition-transform duration-[var(--dur-fast)] ease-[var(--ease-snappy)] group-hover:scale-y-[1.25]">
          <div
            ref={fillRef}
            className="absolute inset-0 bg-primary rounded-full origin-left"
            style={{ transform: "scaleX(0)" }}
          />
        </div>

        {/* Scrub Thumb */}
        <div
          ref={thumbRef}
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white shadow-md border border-primary/40 transition-[transform,opacity] duration-[var(--dur-fast)] ease-[var(--ease-out)] ${
            isSeeking
              ? "opacity-100 scale-125"
              : "opacity-0 scale-[0.85] group-hover:opacity-100 group-hover:scale-100"
          }`}
          style={{ left: "0%" }}
        />

        {/* Floating Scrub Timestamp Tooltip */}
        <div
          ref={tooltipRef}
          aria-hidden="true"
          className={`pointer-events-none absolute -top-7 -translate-x-1/2 px-2 py-0.5 rounded-md bg-elevated border border-line-strong text-[10px] font-mono font-semibold text-ink shadow-lg tabular-nums transition-[opacity,transform] duration-[var(--dur-fast)] ease-[var(--ease-snappy)] ${
            isSeeking ? "opacity-100 translate-y-0 scale-100" : "opacity-0 translate-y-1 scale-95"
          }`}
          style={{ left: "0%" }}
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
      <span className="text-[11px] text-ink-muted font-medium tabular-nums w-9 select-none">
        {formatTime(duration)}
      </span>
    </div>
  );
};

export default React.memo(PlayerProgressBar);
