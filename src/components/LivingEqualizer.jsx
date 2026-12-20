import React, { useEffect, useState } from "react";

const LivingEqualizer = ({ isPlaying = true, className = "" }) => {
  const [isTabVisible, setIsTabVisible] = useState(
    typeof document !== "undefined" ? document.visibilityState !== "hidden" : true
  );

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const handleVis = () => {
      setIsTabVisible(document.visibilityState !== "hidden");
    };
    document.addEventListener("visibilitychange", handleVis);
    return () => document.removeEventListener("visibilitychange", handleVis);
  }, []);

  const active = isPlaying && isTabVisible;
  const pausedClass = active ? "" : "rb-eq-bar-paused";

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-end gap-[2px] h-3.5 w-3.5 ${className}`}
    >
      <span
        className={`w-[3px] rounded-full bg-current rb-eq-bar animate-[rbEq1_0.85s_ease-in-out_infinite] ${pausedClass}`}
        style={!isPlaying ? { transform: "scaleY(0.38)" } : undefined}
      />
      <span
        className={`w-[3px] rounded-full bg-current rb-eq-bar animate-[rbEq2_0.65s_ease-in-out_infinite_0.15s] ${pausedClass}`}
        style={!isPlaying ? { transform: "scaleY(0.68)" } : undefined}
      />
      <span
        className={`w-[3px] rounded-full bg-current rb-eq-bar animate-[rbEq3_0.95s_ease-in-out_infinite_0.3s] ${pausedClass}`}
        style={!isPlaying ? { transform: "scaleY(0.5)" } : undefined}
      />
    </span>
  );
};

export default React.memo(LivingEqualizer);
