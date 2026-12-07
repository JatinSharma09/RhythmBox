import React from "react";

const PageSkeletonFallback = () => {
  return (
    <div className="flex flex-col h-full flex-1 overflow-y-auto bg-background p-6 md:p-8 animate-pulse">
      <div className="h-8 w-48 bg-tint-hover rounded-lg mb-3" />
      <div className="h-4 w-72 bg-tint rounded-md mb-8" />

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {[...Array(10)].map((_, i) => (
          <div
            key={i}
            className="flex flex-col gap-2 p-3 rb-card rounded-2xl"
          >
            <div className="w-full aspect-square bg-tint-hover rounded-xl" />
            <div className="h-4 w-3/4 bg-tint-hover rounded mt-2" />
            <div className="h-3 w-1/2 bg-tint rounded" />
          </div>
        ))}
      </div>
    </div>
  );
};

export default PageSkeletonFallback;
