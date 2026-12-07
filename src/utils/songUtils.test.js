import { describe, it, expect, beforeEach } from "vitest";
import {
  extractAudioUrl,
  extractImageUrl,
  extractArtistName,
  parseDurationSeconds,
  normalizeSong,
} from "./songUtils";
import { formatDurationSpoken, getInteractiveProps } from "./a11y";

describe("songUtils & a11y helpers", () => {
  beforeEach(() => {
    try {
      localStorage.clear();
    } catch {
      // Ignore environments without full localStorage
    }
  });

  it("picks preferred audio quality and rejects jiosaavn HTML page links", () => {
    const raw = {
      url: "https://www.jiosaavn.com/song/sample/123",
      downloadUrl: [
        { quality: "96kbps", url: "https://cdn.example.com/96.mp4" },
        { quality: "160kbps", url: "https://cdn.example.com/160.mp4" },
        { quality: "320kbps", url: "https://cdn.example.com/320.mp4" },
      ],
    };

    expect(extractAudioUrl(raw, "320kbps")).toBe("https://cdn.example.com/320.mp4");
    expect(extractAudioUrl(raw, "160kbps")).toBe("https://cdn.example.com/160.mp4");
    expect(extractAudioUrl(raw, "96kbps")).toBe("https://cdn.example.com/96.mp4");
    expect(
      extractAudioUrl({ url: "https://www.jiosaavn.com/song/only-page/123" })
    ).toBe("");
  });

  it("extracts highest-resolution artwork and nested artist/album fields", () => {
    const song = normalizeSong({
      id: "abc",
      name: "Midnight Track",
      duration: "03:45",
      artists: { primary: [{ id: "art1", name: "Nova" }] },
      album: { id: "alb1", name: "Starlight" },
      image: [
        { quality: "50x50", url: "https://img.example.com/50.jpg" },
        { quality: "500x500", url: "https://img.example.com/500.jpg" },
      ],
      downloadUrl: [{ quality: "320kbps", url: "https://cdn.example.com/320.mp4" }],
    });

    expect(song).toMatchObject({
      id: "abc",
      title: "Midnight Track",
      artist: "Nova",
      artistId: "art1",
      album: "Starlight",
      albumId: "alb1",
      image: "https://img.example.com/500.jpg",
      url: "https://cdn.example.com/320.mp4",
      duration: 225,
    });
    expect(extractImageUrl(null)).toBe("");
    expect(extractArtistName(null)).toBe("Unknown Artist");
    expect(parseDurationSeconds("1:02:05")).toBe(3725);
  });

  it("formats spoken duration and keyboard activation safely", () => {
    expect(formatDurationSpoken(135)).toBe("2 minutes 15 seconds");
    expect(formatDurationSpoken(45)).toBe("45 seconds");

    let called = 0;
    const props = getInteractiveProps(() => {
      called += 1;
    }, "Play card");

    expect(props.role).toBe("button");
    expect(props.tabIndex).toBe(0);
    expect(props["aria-label"]).toBe("Play card");

    const mockCard = { closest: () => null };
    props.onKeyDown({
      key: "Enter",
      target: mockCard,
      currentTarget: mockCard,
      preventDefault: () => {},
    });
    expect(called).toBe(1);

    // Nested child button should NOT trigger parent activation
    const nestedBtn = {};
    props.onKeyDown({
      key: "Enter",
      target: { closest: () => nestedBtn },
      currentTarget: mockCard,
      preventDefault: () => {},
    });
    expect(called).toBe(1);
  });
});
