import React, { useState, useEffect } from "react";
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
  const [timeInfo, setTimeInfo] = useState({
    currentTime: audioEngine.currentTime,
    duration: audioEngine.duration,
    progress: audioEngine.duration > 0 ? (audioEngine.currentTime / audioEngine.duration) * 100 : 0,
  });

  const [isSeeking, setIsSeeking] = useState(false);
  const [seekVal, setSeekVal] = useState(0);

  useEffect(() => {
    const unsubscribe = audioEngine.subscribeTime((info) => {
      if (!isSeeking) {
        setTimeInfo(info);
      }
    });
    return unsubscribe;
  }, [isSeeking]);

  const handleSeekChange = (e) => {
    setIsSeeking(true);
    setSeekVal(parseFloat(e.target.value));
  };

  const handleSeekEnd = (e) => {
    const newTime = parseFloat(e.target.value);
    audioEngine.seek(newTime);
    setIsSeeking(false);
  };

  const displayCurrent = isSeeking ? seekVal : timeInfo.currentTime;
  const remaining = Math.max(0, (timeInfo.duration || 0) - displayCurrent);
  const displayProgress = timeInfo.duration > 0 ? (displayCurrent / timeInfo.duration) * 100 : 0;
  const clampedPct = Math.min(100, Math.max(0, displayProgress));

  return (
    <div className={`w-full ${className}`}>
      <div className="relative h-7 flex items-center cursor-pointer group">
        {/* Pill Track */}
        <div className="relative w-full h-3.5 rounded-full bg-white/18 backdrop-blur-sm overflow-hidden">
          <div
            className="absolute top-0 left-0 h-full bg-white/45 transition-none"
            style={{ width: `${clampedPct}%` }}
          />
          <span
            aria-hidden="true"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-white/60"
          />
        </div>

        {/* Crisp Vertical Pill Handle (Matches reference player scrubber) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-1.5 h-6 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.45)] transition-transform group-hover:scale-y-110"
          style={{ left: `${Math.min(99, Math.max(1, clampedPct))}%` }}
        />

        <input
          type="range"
          min="0"
          max={timeInfo.duration || 0}
          step="0.1"
          value={displayCurrent}
          onChange={handleSeekChange}
          onMouseUp={handleSeekEnd}
          onTouchEnd={handleSeekEnd}
          aria-label="Seek time slider"
          aria-valuemin={0}
          aria-valuemax={Math.round(timeInfo.duration || 0)}
          aria-valuenow={Math.round(displayCurrent || 0)}
          aria-valuetext={`${formatDurationSpoken(displayCurrent)} of ${formatDurationSpoken(timeInfo.duration)}`}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </div>
      <div className="flex justify-between text-xs text-white/75 font-medium tabular-nums mt-1.5">
        <span>{formatTime(displayCurrent)}</span>
        <span>-{formatTime(remaining)}</span>
      </div>
    </div>
  );
};

export default React.memo(FullScreenProgressBar);
