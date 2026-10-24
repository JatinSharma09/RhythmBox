/**
 * RhythmBox Song Utility Functions
 * Safe data normalization across raw API responses, search results, and localStorage
 */

export function extractAudioUrl(raw) {
  if (!raw) return "";
  if (typeof raw.url === "string" && raw.url) return raw.url;
  if (Array.isArray(raw.downloadUrl) && raw.downloadUrl.length > 0) {
    // Prefer highest available bitrate (usually index 4 or the last item)
    for (let i = raw.downloadUrl.length - 1; i >= 0; i--) {
      if (raw.downloadUrl[i]?.url) return raw.downloadUrl[i].url;
    }
  }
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
    duration: raw.duration || 0,
  };
}
