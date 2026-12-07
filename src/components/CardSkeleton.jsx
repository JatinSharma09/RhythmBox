import React from "react";

const CardSkeleton = ({ compact = false }) => {
  if (compact) {
    return (
      <div className="flex items-center gap-3 p-2 rounded-2xl rb-card animate-pulse">
        <div className="w-12 h-12 rounded-xl bg-tint-hover flex-shrink-0" />
        <div className="flex-1 min-w-0 space-y-2">
          <div className="h-4 bg-tint-hover rounded w-3/4" />
          <div className="h-3 bg-tint rounded w-1/2" />
        </div>
        <div className="w-5 h-5 bg-tint rounded-full flex-shrink-0" />
      </div>
    );
  }

  return (
    <div className="relative w-full rb-card rounded-2xl overflow-hidden p-3 animate-pulse">
      <div className="relative w-full aspect-square rounded-xl bg-tint-hover mb-3" />
      <div className="space-y-2">
        <div className="h-4 bg-tint-hover rounded w-3/4" />
        <div className="h-3 bg-tint rounded w-1/2" />
      </div>
    </div>
  );
};

export default CardSkeleton;
