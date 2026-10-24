import React, { useState, useEffect } from "react";
import audioEngine from "../services/audioEngine";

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
  const displayProgress = timeInfo.duration > 0 ? (displayCurrent / timeInfo.duration) * 100 : 0;

  return (
    <div className={`w-full ${className}`}>
      <div className="relative h-1.5 bg-white/20 rounded-full overflow-hidden cursor-pointer group">
        <div
          className="absolute top-0 left-0 h-full bg-white rounded-full transition-none group-hover:bg-primary"
          style={{ width: `${Math.min(100, Math.max(0, displayProgress))}%` }}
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
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </div>
      <div className="flex justify-between text-xs text-white/60 font-medium tabular-nums mt-2">
        <span>{formatTime(displayCurrent)}</span>
        <span>{formatTime(timeInfo.duration)}</span>
      </div>
    </div>
  );
};

export default React.memo(FullScreenProgressBar);
