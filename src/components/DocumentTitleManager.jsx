import React, { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { usePlayerState, usePlayerDispatch } from "../context/PlayerContext";
import { getDocumentTitle } from "../utils/documentTitle";

const DocumentTitleManager = () => {
  const { pathname } = useLocation();
  const { isPlaying, currentSong } = usePlayerState();
  const { cleanTitle } = usePlayerDispatch();

  useEffect(() => {
    document.title = getDocumentTitle({
      isPlaying,
      currentSong,
      cleanTitle,
      pathname,
    });
  }, [isPlaying, currentSong, cleanTitle, pathname]);

  const title = currentSong?.title ? cleanTitle(currentSong.title) : "";
  const announcement = title
    ? `${isPlaying ? "Now playing" : "Paused"}: ${title}${currentSong?.artist ? ` by ${currentSong.artist}` : ""}`
    : "";

  return (
    <div className="sr-only" aria-live="polite" aria-atomic="true">
      {announcement}
    </div>
  );
};

export default DocumentTitleManager;
