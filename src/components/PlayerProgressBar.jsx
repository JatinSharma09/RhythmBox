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

const PlayerProgressBar = ({ className = "", edgeOnly = false }) => {
  const [timeInfo, setTimeInfo] = useState({
    currentTime: audioEngine.currentTime,
    duration: audioEngine.duration,
    progress:
      audioEngine.duration > 0
        ? (audioEngine.currentTime / audioEngine.duration) * 100
        : 0,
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
  const displayProgress =
    timeInfo.duration > 0 ? (displayCurrent / timeInfo.duration) * 100 : 0;
  const clampedPercent = Math.min(100, Math.max(0, displayProgress));

  if (edgeOnly) {
    return (
      <div className={`w-full h-[2.5px] bg-tint overflow-hidden ${className}`}>
        <div
          className="h-full bg-primary transition-none"
          style={{ width: `${clampedPercent}%` }}
        />
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-3 w-full group ${className}`}>
      <span className="text-[11px] text-ink-muted font-medium tabular-nums w-9 text-right select-none">
        {formatTime(displayCurrent)}
      </span>
      <div className="relative flex-1 h-1.5 bg-tint-hover rounded-full overflow-hidden cursor-pointer group-hover:h-2 transition-all">
        <div
          className="absolute top-0 left-0 h-full bg-primary rounded-full transition-none"
          style={{ width: `${clampedPercent}%` }}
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
      <span className="text-[11px] text-ink-muted font-medium tabular-nums w-9 select-none">
        {formatTime(timeInfo.duration)}
      </span>
    </div>
  );
};

export default React.memo(PlayerProgressBar);
