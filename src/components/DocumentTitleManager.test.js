import { describe, it, expect } from "vitest";
import { getDocumentTitle } from "../utils/documentTitle";

describe("getDocumentTitle", () => {
  const cleanTitle = (t) => String(t || "").replace(/&quot;/g, '"');

  it("formats playing track title and artist", () => {
    expect(
      getDocumentTitle({
        isPlaying: true,
        currentSong: { title: "Kesariya", artist: "Arijit Singh" },
        cleanTitle,
        pathname: "/",
      })
    ).toBe("Kesariya - Arijit Singh • RhythmBox");
  });

  it("formats route titles when paused or idle", () => {
    expect(
      getDocumentTitle({
        isPlaying: false,
        currentSong: { title: "Kesariya", artist: "Arijit Singh" },
        cleanTitle,
        pathname: "/playlists",
      })
    ).toBe("Playlists • RhythmBox");

    expect(
      getDocumentTitle({
        isPlaying: false,
        currentSong: {},
        cleanTitle,
        pathname: "/artist/123",
      })
    ).toBe("Artist • RhythmBox");
  });
});
