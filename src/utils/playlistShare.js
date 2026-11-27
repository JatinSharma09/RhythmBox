/**
 * RhythmBox URL-Shareable Playlist Encoder & Decoder
 * Encodes playlist metadata + compact normalized tracks into UTF-8 safe Base64 URLs
 * without any backend dependency.
 */

import { normalizeSong } from "./songUtils";

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64Url) {
  let b64 = String(b64Url).replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4 !== 0) {
    b64 += "=";
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Compress a playlist into a compact share payload and build a shareable URL
 */
export function encodePlaylistToUrl(playlist, origin = typeof window !== "undefined" ? window.location.origin : "") {
  if (!playlist || typeof playlist !== "object") {
    throw new Error("Invalid playlist");
  }

  const compactSongs = (playlist.songs || [])
    .map(normalizeSong)
    .filter((s) => s && s.id && s.url)
    .slice(0, 60)
    .map((s) => ({
      i: s.id,
      t: s.title,
      a: s.artist,
      ai: s.artistId || undefined,
      al: s.album,
      ali: s.albumId || undefined,
      im: s.image,
      u: s.url,
      d: s.duration || 0,
    }));

  const payload = {
    v: 1,
    n: String(playlist.name || "Shared Playlist").slice(0, 80),
    ds: playlist.description ? String(playlist.description).slice(0, 160) : "",
    s: compactSongs,
  };

  const encoded = toBase64Url(JSON.stringify(payload));
  return `${origin}/playlist/shared?data=${encoded}`;
}

/**
 * Decode a URL query `data` parameter back into a normalized playlist object
 */
export function decodePlaylistFromParam(encoded) {
  if (!encoded || typeof encoded !== "string") return null;
  try {
    const jsonStr = fromBase64Url(encoded.trim());
    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.s)) {
      return null;
    }

    const songs = parsed.s
      .map((item) =>
        normalizeSong({
          id: item.i,
          title: item.t,
          artist: item.a,
          artistId: item.ai,
          album: item.al,
          albumId: item.ali,
          image: item.im,
          url: item.u,
          duration: item.d,
        })
      )
      .filter((s) => s && s.url && !s.url.includes("jiosaavn.com/song"));

    return {
      id: `shared-${Date.now()}`,
      name: String(parsed.n || "Shared Playlist"),
      description: String(parsed.ds || ""),
      isShared: true,
      songs,
      songCount: songs.length,
      image: songs[0]?.image || "",
    };
  } catch (err) {
    console.warn("[playlistShare] Failed to decode shared playlist:", err);
    return null;
  }
}

/**
 * Trigger native Web Share if available, else copy URL to clipboard
 */
export async function sharePlaylist(playlist) {
  const url = encodePlaylistToUrl(playlist);

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: `${playlist.name || "RhythmBox Playlist"} • RhythmBox`,
        text: `Listen to "${playlist.name}" (${playlist.songs?.length || 0} songs) on RhythmBox`,
        url,
      });
      return { method: "share", url };
    } catch (err) {
      if (err?.name === "AbortError") {
        return { method: "cancelled", url };
      }
      // Fall through to clipboard copy
    }
  }

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(url);
    return { method: "clipboard", url };
  }

  return { method: "url", url };
}
