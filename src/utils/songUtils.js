/**
 * RhythmBox Song Utility Functions
 * Safe data normalization across raw API responses, search results, and localStorage
 */

export const AUDIO_QUALITIES = [
  { id: "320kbps", label: "High Fidelity (320 kbps)", description: "Best audio resolution & detail" },
  { id: "160kbps", label: "Standard (160 kbps)", description: "Smooth streaming & balanced data" },
  { id: "96kbps", label: "Data Saver (96 kbps)", description: "Fastest loading on low bandwidth" },
];

export function getSavedAudioQuality() {
  try {
    return localStorage.getItem("rhythmbox_audio_quality") || "320kbps";
  } catch {
    return "320kbps";
  }
}

export function extractAudioUrl(raw, preferredQuality) {
  if (!raw) return "";

  const target = preferredQuality || getSavedAudioQuality();

  // 1. Check downloadUrl array first (preferred: contains direct CDN audio files from JioSaavn API)
  if (Array.isArray(raw.downloadUrl) && raw.downloadUrl.length > 0) {
    const validItems = raw.downloadUrl.filter((item) => {
      const u = typeof item === "string" ? item : item?.url;
      return u && typeof u === "string" && !u.includes("jiosaavn.com/song") && !u.includes("jiosaavn.com/album");
    });

    if (validItems.length > 0) {
      // Look for exact bitrate match (e.g., quality: "320kbps")
      const exactMatch = validItems.find((item) => {
        if (typeof item === "object" && item?.quality) {
          return item.quality.toLowerCase().replace(/\s+/g, "") === target.toLowerCase().replace(/\s+/g, "");
        }
        return false;
      });

      if (exactMatch) {
        return typeof exactMatch === "string" ? exactMatch : exactMatch.url;
      }

      // If user selected 96kbps Data Saver, prefer lower bitrate
      if (target === "96kbps") {
        const saver = validItems.find((item) => {
          const q = item?.quality?.toLowerCase() || "";
          return q.includes("96") || q.includes("48") || q.includes("12");
        });
        if (saver) return typeof saver === "string" ? saver : saver.url;
        const first = validItems[0];
        return typeof first === "string" ? first : first.url;
      }

      // If user selected 160kbps Standard
      if (target === "160kbps") {
        const std = validItems.find((item) => {
          const q = item?.quality?.toLowerCase() || "";
          return q.includes("160");
        });
        if (std) return typeof std === "string" ? std : std.url;
      }

      // Default fallback: return highest quality (last item)
      const highest = validItems[validItems.length - 1];
      return typeof highest === "string" ? highest : highest.url;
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

export function extractArtistId(raw) {
  if (!raw) return "";
  if (raw.artistId) return String(raw.artistId);
  if (raw.artists?.primary?.[0]?.id) return String(raw.artists.primary[0].id);
  if (raw.artists?.all?.[0]?.id) return String(raw.artists.all[0].id);
  return "";
}

export function extractAlbumId(raw) {
  if (!raw) return "";
  if (raw.albumId) return String(raw.albumId);
  if (typeof raw.album === "object" && raw.album?.id) return String(raw.album.id);
  return "";
}

export function parseDurationSeconds(val) {
  if (typeof val === "number" && Number.isFinite(val)) return Math.max(0, Math.round(val));
  if (typeof val === "string" && val.trim()) {
    if (val.includes(":")) {
      const parts = val.split(":").map(Number);
      if (parts.length === 2 && !parts.some(isNaN)) return parts[0] * 60 + parts[1];
      if (parts.length === 3 && !parts.some(isNaN)) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    const n = Number(val);
    if (Number.isFinite(n)) return Math.max(0, Math.round(n));
  }
  return 0;
}

export function normalizeSong(raw) {
  if (!raw) return null;
  return {
    id: String(raw.id || Date.now()),
    title: raw.name || raw.title || "Unknown Title",
    artist: extractArtistName(raw),
    artistId: extractArtistId(raw),
    album: (typeof raw.album === "object" ? raw.album?.name : raw.album) || "RhythmBox",
    albumId: extractAlbumId(raw),
    image: extractImageUrl(raw) || "https://placehold.co/170x170/222222/FFFFFF?text=Song",
    url: extractAudioUrl(raw),
    duration: parseDurationSeconds(raw.duration),
    downloadUrl: Array.isArray(raw.downloadUrl) ? raw.downloadUrl : undefined,
  };
}
