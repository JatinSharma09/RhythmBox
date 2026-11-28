import { useEffect } from "react";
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

  return null;
};

export default DocumentTitleManager;
