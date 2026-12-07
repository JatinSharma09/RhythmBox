import { describe, it, expect } from "vitest";
import { buildForYouRecommendations } from "./mixEngine";
import { encodePlaylistToUrl, decodePlaylistFromParam } from "../utils/playlistShare";

const makeSong = (id, title, artist, album = "Album") => ({
  id: String(id),
  title,
  artist,
  artistId: `art_${artist.replace(/\s+/g, "_")}`,
  album,
  albumId: `alb_${id}`,
  image: `https://img.example.com/${id}.jpg`,
  url: `https://cdn.example.com/${id}.mp4`,
  duration: 210,
});

describe("mixEngine.buildForYouRecommendations", () => {
  const trending = [
    makeSong(1, "Trending Track One", "Pritam"),
    makeSong(2, "Trending Chill Lofi", "Arijit Singh"),
    makeSong(3, "Workout Party Mix", "Badshah"),
    makeSong(4, "Hanuman Chalisa", "Shankar Mahadevan"),
    makeSong(5, "Romantic Song", "Arijit Singh"),
    makeSong(6, "Soft Night Rain", "Shreya Ghoshal"),
  ];

  it("handles cold-start cleanly when favorites and history are empty", () => {
    const res = buildForYouRecommendations({
      favorites: [],
      history: [],
      playlists: [],
      trendingSongs: trending,
      homePlaylists: [],
      activeMood: "all",
    });

    expect(res.quickPicks.length).toBeGreaterThan(0);
    expect(res.mixes.length).toBeGreaterThan(0);
    expect(res.topArtist).toBe("");
  });

  it("prioritizes top artist affinity and builds Artist Spotlight mix", () => {
    const favs = [
      makeSong(10, "Tum Hi Ho", "Arijit Singh"),
      makeSong(11, "Channa Mereya", "Arijit Singh"),
    ];

    const res = buildForYouRecommendations({
      favorites: favs,
      history: [makeSong(3, "Workout Party Mix", "Badshah")],
      playlists: [],
      trendingSongs: trending,
      homePlaylists: [],
      activeMood: "all",
    });

    expect(res.topArtist).toBe("Arijit Singh");
    const artistMix = res.mixes.find((m) => m.id === "mix-artist-spotlight");
    expect(artistMix).toBeDefined();
    expect(artistMix.name).toContain("Arijit Singh");
    expect(res.quickPicks[0].artist).toBe("Arijit Singh");
  });

  it("filters Quick Picks cleanly when a mood filter is selected", () => {
    const res = buildForYouRecommendations({
      favorites: [],
      history: [],
      playlists: [],
      trendingSongs: trending,
      homePlaylists: [],
      activeMood: "devotional",
    });

    expect(res.quickPicks[0].title).toBe("Hanuman Chalisa");
  });

  it("enriches missing duration from catalog pool when history/favorites lack duration", () => {
    const staleFav = {
      id: "4",
      title: "Hanuman Chalisa",
      artist: "Anup Jalota",
      url: "https://cdn.example.com/4.mp4",
      duration: 0,
    };

    const res = buildForYouRecommendations({
      favorites: [staleFav],
      history: [],
      playlists: [],
      trendingSongs: trending,
      homePlaylists: [],
      activeMood: "all",
    });

    const replayMix = res.mixes.find((m) => m.id === "mix-daily-replay");
    const matched = replayMix?.songs.find((s) => s.id === "4");
    expect(matched?.duration).toBe(210);
  });
});

describe("playlistShare encoding & decoding", () => {
  it("encodes and decodes UTF-8 playlist roundtrip accurately", () => {
    const playlist = {
      id: "custom-1",
      name: "Late Night Vibes 🌙",
      description: "Chill & Acoustic picks",
      songs: [
        makeSong("s1", "Tum Hi Ho", "Arijit Singh", "Aashiqui 2"),
        makeSong("s2", "केसरिया", "Arijit Singh", "Brahmastra"),
      ],
    };

    const shareUrl = encodePlaylistToUrl(playlist, "https://rhythmbox.app");
    expect(shareUrl.startsWith("https://rhythmbox.app/playlist/shared?data=")).toBe(true);

    const encodedParam = shareUrl.split("?data=")[1];
    const decoded = decodePlaylistFromParam(encodedParam);

    expect(decoded).not.toBeNull();
    expect(decoded.name).toBe("Late Night Vibes 🌙");
    expect(decoded.description).toBe("Chill & Acoustic picks");
    expect(decoded.isShared).toBe(true);
    expect(decoded.songs).toHaveLength(2);
    expect(decoded.songs[1].title).toBe("केसरिया");
    expect(decoded.songs[0].artistId).toBe("art_Arijit_Singh");
  });

  it("returns null safely on malformed share data", () => {
    expect(decodePlaylistFromParam("not-valid-base64!!!")).toBeNull();
    expect(decodePlaylistFromParam("")).toBeNull();
  });
});
