import React from "react";

const LivingEqualizer = ({ isPlaying = true, className = "" }) => {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-end gap-[2px] h-3.5 w-3.5 ${className}`}
    >
      <span
        className={`w-[3px] rounded-full bg-current origin-bottom ${
          isPlaying ? "animate-[rbEq1_0.85s_ease-in-out_infinite]" : "h-1.5"
        }`}
        style={isPlaying ? { height: "100%" } : undefined}
      />
      <span
        className={`w-[3px] rounded-full bg-current origin-bottom ${
          isPlaying ? "animate-[rbEq2_0.65s_ease-in-out_infinite_0.15s]" : "h-2.5"
        }`}
        style={isPlaying ? { height: "100%" } : undefined}
      />
      <span
        className={`w-[3px] rounded-full bg-current origin-bottom ${
          isPlaying ? "animate-[rbEq3_0.95s_ease-in-out_infinite_0.3s]" : "h-2"
        }`}
        style={isPlaying ? { height: "100%" } : undefined}
      />
    </span>
  );
};

export default LivingEqualizer;
