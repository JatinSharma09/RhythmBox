import React from "react";
import CardSkeleton from "./CardSkeleton";

const PageSkeletonFallback = () => {
  return (
    <div className="flex flex-col h-full flex-1 overflow-y-auto bg-background p-6 md:p-8 animate-pulse">
      {/* Skeleton Header */}
      <div className="h-8 w-48 bg-white/10 rounded-lg mb-3" />
      <div className="h-4 w-72 bg-white/5 rounded-md mb-8" />

      {/* Skeleton Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {[...Array(10)].map((_, i) => (
          <div key={i} className="flex flex-col gap-2 p-3 bg-surface rounded-2xl border border-white/5">
            <div className="w-full aspect-square bg-white/10 rounded-xl" />
            <div className="h-4 w-3/4 bg-white/10 rounded mt-2" />
            <div className="h-3 w-1/2 bg-white/5 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
};

export default PageSkeletonFallback;
