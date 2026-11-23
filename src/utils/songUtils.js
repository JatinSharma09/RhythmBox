/**
 * RhythmBox Song Utility Functions
 * Safe data normalization across raw API responses, search results, and localStorage
 */

export function extractAudioUrl(raw) {
  if (!raw) return "";

  // 1. Check downloadUrl array first (preferred: contains direct CDN audio files from JioSaavn API)
  if (Array.isArray(raw.downloadUrl) && raw.downloadUrl.length > 0) {
    for (let i = raw.downloadUrl.length - 1; i >= 0; i--) {
      const item = raw.downloadUrl[i];
      const u = typeof item === "string" ? item : item?.url;
      if (u && typeof u === "string" && !u.includes("jiosaavn.com/song") && !u.includes("jiosaavn.com/album")) {
        return u;
      }
    }
  }

  // 2. Direct audio URL (must be an actual audio stream, NOT a jiosaavn.com webpage)
  if (typeof raw.url === "string" && raw.url) {
    if (!raw.url.includes("jiosaavn.com/song") && !raw.url.includes("jiosaavn.com/album")) {
      return raw.url;
    }
  }

  if (typeof raw.audioUrl === "string" && raw.audioUrl) return raw.audioUrl;
  if (typeof raw.media_url === "string" && raw.media_url) return raw.media_url;

  return "";
}

export function extractImageUrl(raw) {
  if (!raw) return "";
  if (typeof raw.image === "string" && raw.image) return raw.image;
  if (Array.isArray(raw.image) && raw.image.length > 0) {
    for (let i = raw.image.length - 1; i >= 0; i--) {
      if (raw.image[i]?.url) return raw.image[i].url;
    }
  }
  return "";
}

export function extractArtistName(raw) {
  if (!raw) return "Unknown Artist";
  if (typeof raw.artist === "string" && raw.artist) return raw.artist;
  if (raw.artists?.primary?.[0]?.name) return raw.artists.primary[0].name;
  if (raw.artists?.all?.[0]?.name) return raw.artists.all[0].name;
  if (typeof raw.primaryArtists === "string") return raw.primaryArtists;
  return "Unknown Artist";
}

export function normalizeSong(raw) {
  if (!raw) return null;
  return {
    id: String(raw.id || Date.now()),
    title: raw.name || raw.title || "Unknown Title",
    artist: extractArtistName(raw),
    album: (typeof raw.album === "object" ? raw.album?.name : raw.album) || "RhythmBox",
    image: extractImageUrl(raw) || "https://placehold.co/170x170/222222/FFFFFF?text=Song",
    url: extractAudioUrl(raw),
    duration: Number(raw.duration) || 0,
    downloadUrl: Array.isArray(raw.downloadUrl) ? raw.downloadUrl : undefined,
  };
}
