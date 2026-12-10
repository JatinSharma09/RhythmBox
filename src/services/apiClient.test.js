import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import api, { FEATURED_PLAYLIST_NAMES } from "./apiClient";

describe("apiClient", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    try {
      sessionStorage.clear();
    } catch {
      // Ignore if sessionStorage unavailable in Node
    }
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("returns empty structure for blank search queries without network calls", async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy;

    const result = await api.searchAll("   ");
    expect(result).toEqual({ songs: [], albums: [], artists: [], playlists: [] });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("filters out local custom/shared/mix IDs in getSongsByIds", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [{ id: "real123", duration: 190 }] }),
    });
    globalThis.fetch = fetchSpy;

    const emptyRes = await api.getSongsByIds(["custom-1", "shared-2", "mix-3"]);
    expect(emptyRes).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();

    const realRes = await api.getSongsByIds(["custom-1", "real123"]);
    expect(realRes).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toContain("ids=real123");
  });

  it("falls back to direct endpoint if local /api proxy fails", async () => {
    const fetchSpy = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Proxy unreachable"))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: { id: "alb-9", name: "Fallback Album" } }),
      });
    globalThis.fetch = fetchSpy;

    const album = await api.getAlbum("alb-9");
    expect(album).toEqual({ id: "alb-9", name: "Fallback Album" });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy.mock.calls[0][0]).toContain("/api/albums");
    expect(fetchSpy.mock.calls[1][0]).toContain("https://saavanapi-mu.vercel.app/api/albums");
  });

  it("propagates pre-aborted AbortSignal without firing fetch", async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy;

    const controller = new AbortController();
    controller.abort();

    await expect(api.searchAll("arijit", controller.signal)).rejects.toThrow();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("supports subset names and custom limit in getFeaturedPlaylists", async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            playlists: {
              results: [
                {
                  id: "pl-1",
                  name: "Monsoon",
                  url: "https://www.jiosaavn.com/featured/monsoon/123",
                  image: [{ url: "a" }, { url: "b" }, { url: "c" }],
                },
              ],
            },
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            id: "pl-1",
            name: "Monsoon",
            songs: [{ id: "s1" }],
            songCount: 1,
          },
        }),
      });
    globalThis.fetch = fetchSpy;

    expect(FEATURED_PLAYLIST_NAMES.length).toBeGreaterThanOrEqual(4);
    const playlists = await api.getFeaturedPlaylists(FEATURED_PLAYLIST_NAMES.slice(1, 2), { limit: 20 });

    expect(playlists).toHaveLength(1);
    expect(playlists[0].id).toBe("pl-1");
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy.mock.calls[1][0]).toContain("limit=20");
  });

  it("fetches direct song suggestions and falls back to search for local IDs", async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [{ id: "sug-1", name: "Similar Track" }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            results: [{ id: "srch-1", name: "Artist Match" }],
          },
        }),
      });
    globalThis.fetch = fetchSpy;

    const direct = await api.getSongSuggestions({ id: "track123", artist: "Arijit Singh" }, 10);
    expect(direct).toHaveLength(1);
    expect(direct[0].id).toBe("sug-1");
    expect(fetchSpy.mock.calls[0][0]).toContain("/songs/track123/suggestions");

    const fallback = await api.getSongSuggestions({ id: "custom-9", artist: "Arijit Singh" }, 10);
    expect(fallback).toHaveLength(1);
    expect(fallback[0].id).toBe("srch-1");
    expect(fetchSpy.mock.calls[1][0]).toContain("/search/songs");
  });
});
