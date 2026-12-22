import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

/**
 * Handles OS-level Web Share Target GET launches (`/share-target?title=&text=&url=`).
 * - Shared RhythmBox playlist URLs (`/playlist/shared?data=...`) open directly.
 * - Other shared titles/text redirect cleanly to `/explore?q=...`.
 */
const ShareTarget = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const title = (searchParams.get("title") || "").trim();
    const text = (searchParams.get("text") || "").trim();
    const url = (searchParams.get("url") || "").trim();

    const combined = `${url} ${text}`;
    const playlistMatch = combined.match(/\/playlist\/shared\?data=([A-Za-z0-9\-_]+)/);
    if (playlistMatch && playlistMatch[1]) {
      navigate(`/playlist/shared?data=${encodeURIComponent(playlistMatch[1])}`, {
        replace: true,
      });
      return;
    }

    const strippedText = text.replace(/https?:\/\/\S+/gi, "").trim();
    const query = title || strippedText;
    if (query) {
      navigate(`/explore?q=${encodeURIComponent(query.slice(0, 120))}`, { replace: true });
      return;
    }

    navigate("/", { replace: true });
  }, [navigate, searchParams]);

  return null;
};

export default ShareTarget;
