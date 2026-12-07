import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import api from "./apiClient";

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
});
