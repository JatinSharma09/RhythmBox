/**
 * RhythmBox Offline Track Downloads Service (Pure Cache API Architecture)
 * - Zero IndexedDB: stores audio streams, cover artwork, and track manifest inside Cache API
 * - Supports instant in-app offline playback + direct "Save to Device (.m4a)" export
 * - Serialized manifest persistence + live progress streaming & cancellation
 */

import { normalizeSong, getSavedAudioQuality } from "../utils/songUtils";

const AUDIO_CACHE_NAME = "rhythmbox-offline-audio-v1";
const ARTWORK_CACHE_NAME = "rhythmbox-offline-artwork-v1";
const META_CACHE_NAME = "rhythmbox-offline-meta-v1";
const MANIFEST_URL = "/__offline_manifest__.json";
const FALLBACK_META_KEY = "rhythmbox_offline_tracks_fallback";

export function sanitizeFilename(name) {
  return String(name || "Track")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildDeviceFilename(song) {
  const title = sanitizeFilename(song?.title || "Track");
  const artist = sanitizeFilename(song?.artist || "");
  const base = artist && artist !== "Unknown Artist" ? `${title} - ${artist}` : title;
  return `${base.slice(0, 140)}.m4a`;
}

class OfflineDownloadsService {
  constructor() {
    this.subscribers = new Set();
    this.idSubscribers = new Set();
    this.activeDownloads = new Map(); // id -> { progress, controller, song }
    this.downloadedMap = new Map(); // id -> metadata
    this._downloadedIdsCache = new Set();
    this.objectUrlCache = new Map(); // id -> blobUrl
    this.initialized = false;
    this.initPromise = null;
    this._metaWriteQueue = Promise.resolve();
  }

  async init() {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        const tracks = await this._readManifest();
        this.downloadedMap.clear();
        for (const t of tracks) {
          if (t?.id) {
            this.downloadedMap.set(String(t.id), t);
          }
        }
      } catch (err) {
        console.warn("[OfflineDownloads] Init failed:", err);
      } finally {
        this.initialized = true;
        this._refreshIdSubscribers();
        this._notify();
      }
    })();

    return this.initPromise;
  }

  async _readManifest() {
    if (typeof caches !== "undefined") {
      try {
        const cache = await caches.open(META_CACHE_NAME);
        const res = await cache.match(MANIFEST_URL);
        if (res) {
          const parsed = await res.json();
          if (Array.isArray(parsed)) return parsed;
        }
      } catch (err) {
        console.warn("[OfflineDownloads] Failed to read Cache API manifest:", err);
      }
    }

    // Fallback (e.g., tests or non-Cache API environments)
    try {
      const raw = localStorage.getItem(FALLBACK_META_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  _persistManifest() {
    const tracks = Array.from(this.downloadedMap.values());
    this._metaWriteQueue = this._metaWriteQueue.then(async () => {
      if (typeof caches !== "undefined") {
        try {
          const cache = await caches.open(META_CACHE_NAME);
          await cache.put(
            MANIFEST_URL,
            new Response(JSON.stringify(tracks), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            })
          );
          return;
        } catch (err) {
          console.warn("[OfflineDownloads] Failed to write Cache API manifest:", err);
        }
      }

      try {
        localStorage.setItem(FALLBACK_META_KEY, JSON.stringify(tracks));
      } catch {
        // Ignore storage error
      }
    });
    return this._metaWriteQueue;
  }

  _audioCacheKey(id) {
    return `/__offline_audio__/${encodeURIComponent(String(id))}`;
  }

  _artworkCacheKey(id) {
    return `/__offline_artwork__/${encodeURIComponent(String(id))}`;
  }

  isDownloaded(id) {
    if (!id) return false;
    return this.downloadedMap.has(String(id));
  }

  getDownloadState(id) {
    if (!id) return { status: "idle", progress: 0 };
    const key = String(id);
    if (this.activeDownloads.has(key)) {
      return {
        status: "downloading",
        progress: this.activeDownloads.get(key).progress,
      };
    }
    if (this.downloadedMap.has(key)) {
      return { status: "downloaded", progress: 100 };
    }
    return { status: "idle", progress: 0 };
  }

  getSnapshot() {
    const downloads = Array.from(this.downloadedMap.values()).sort(
      (a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0)
    );
    const active = Array.from(this.activeDownloads.entries()).map(([id, info]) => ({
      id,
      progress: info.progress,
      song: info.song,
    }));
    const totalBytes = downloads.reduce((acc, d) => acc + (Number(d.sizeBytes) || 0), 0);
    return {
      downloads,
      active,
      totalBytes,
      count: downloads.length,
    };
  }

  subscribe(callback) {
    this.subscribers.add(callback);
    this.init().then(() => {
      try {
        callback(this.getSnapshot());
      } catch {
        // Ignore
      }
    });
    return () => this.subscribers.delete(callback);
  }

  subscribeDownloadedIds = (callback) => {
    this.idSubscribers.add(callback);
    this.init();
    return () => this.idSubscribers.delete(callback);
  };

  getDownloadedIdsSnapshot = () => this._downloadedIdsCache;

  _refreshIdSubscribers() {
    this._downloadedIdsCache = new Set(this.downloadedMap.keys());
    for (const sub of this.idSubscribers) {
      try {
        sub();
      } catch {
        // Ignore subscriber error
      }
    }
  }

  _notify() {
    const snapshot = this.getSnapshot();
    for (const sub of this.subscribers) {
      try {
        sub(snapshot);
      } catch (err) {
        console.error("[OfflineDownloads] Subscriber error:", err);
      }
    }
  }

  async _fetchAudioBlobWithProgress(url, signal, onProgress) {
    const res = await fetch(url, { signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const contentType = res.headers.get("content-type") || "audio/mp4";
    const contentLength = parseInt(res.headers.get("content-length") || "0", 10);

    if (res.body && typeof res.body.getReader === "function") {
      const reader = res.body.getReader();
      const chunks = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;

        if (contentLength > 0 && onProgress) {
          const pct = Math.min(98, Math.max(5, Math.round((received / contentLength) * 100)));
          onProgress(pct);
        }
      }
      const blob = new Blob(chunks, { type: contentType });
      return { blob, sizeBytes: received || blob.size, contentType };
    }

    const blob = await res.blob();
    return { blob, sizeBytes: blob.size, contentType };
  }

  /**
   * Download a song into Cache API for in-app offline playback
   */
  async downloadTrack(rawSong) {
    await this.init();
    const song = normalizeSong(rawSong);
    if (!song || !song.id || !song.url) {
      throw new Error("Track does not have a valid audio stream URL");
    }

    const id = String(song.id);
    if (this.downloadedMap.has(id)) {
      return this.downloadedMap.get(id);
    }
    if (this.activeDownloads.has(id)) {
      return null;
    }

    const controller = new AbortController();
    this.activeDownloads.set(id, { progress: 1, controller, song });
    this._notify();

    try {
      let audioBlob = null;
      let sizeBytes = 0;
      let contentType = "audio/mp4";
      let cachedViaOpaque = false;

      try {
        const fetched = await this._fetchAudioBlobWithProgress(
          song.url,
          controller.signal,
          (pct) => {
            const entry = this.activeDownloads.get(id);
            if (entry && entry.progress !== pct) {
              entry.progress = pct;
              this._notify();
            }
          }
        );
        audioBlob = fetched.blob;
        sizeBytes = fetched.sizeBytes;
        contentType = fetched.contentType;
      } catch (fetchErr) {
        if (fetchErr.name === "AbortError") {
          throw fetchErr;
        }
        // Fallback if CDN omits CORS headers: opaque cache via Cache API
        if (typeof caches !== "undefined") {
          const opaqueRes = await fetch(song.url, {
            mode: "no-cors",
            signal: controller.signal,
          });
          const cache = await caches.open(AUDIO_CACHE_NAME);
          await cache.put(song.url, opaqueRes);
          cachedViaOpaque = true;
          sizeBytes = Math.round((Number(song.duration) || 180) * 20000);
        } else {
          throw fetchErr;
        }
      }

      if (!cachedViaOpaque && audioBlob && typeof caches !== "undefined") {
        const cache = await caches.open(AUDIO_CACHE_NAME);
        const cacheResponse = new Response(audioBlob, {
          status: 200,
          headers: {
            "Content-Type": contentType,
            "Content-Length": String(sizeBytes),
          },
        });
        await cache.put(this._audioCacheKey(id), cacheResponse);
      }

      // Cache artwork best-effort
      if (song.image && typeof caches !== "undefined" && !song.image.includes("placehold.co")) {
        try {
          const imgRes = await fetch(song.image, { signal: controller.signal });
          if (imgRes.ok) {
            const imgCache = await caches.open(ARTWORK_CACHE_NAME);
            await imgCache.put(this._artworkCacheKey(id), imgRes.clone());
          }
        } catch {
          // Artwork offline caching is optional
        }
      }

      const metadata = {
        ...song,
        quality: getSavedAudioQuality(),
        sizeBytes,
        cachedViaOpaque,
        downloadedAt: Date.now(),
      };

      this.downloadedMap.set(id, metadata);
      this._refreshIdSubscribers();
      await this._persistManifest();

      return metadata;
    } finally {
      this.activeDownloads.delete(id);
      this._notify();
    }
  }

  /**
   * Save a song directly to the user's device Downloads folder as a .m4a file.
   * Reuses Cache API audio blob instantaneously if already downloaded offline!
   */
  async saveToDevice(rawSong) {
    await this.init();
    const song = normalizeSong(rawSong);
    if (!song || !song.url) {
      throw new Error("Track does not have a valid audio stream URL");
    }

    const id = String(song.id);
    const filename = buildDeviceFilename(song);
    let blob = null;

    // 1. Check Cache API first to avoid redundant network bandwidth
    if (typeof caches !== "undefined" && this.downloadedMap.has(id)) {
      try {
        const cache = await caches.open(AUDIO_CACHE_NAME);
        const cachedRes = await cache.match(this._audioCacheKey(id));
        if (cachedRes && cachedRes.type !== "opaque") {
          blob = await cachedRes.blob();
        }
      } catch {
        // Fall through to network fetch
      }
    }

    // 2. Otherwise fetch directly from stream URL
    if (!blob) {
      const res = await fetch(song.url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      blob = await res.blob();
    }

    if (typeof document === "undefined" || typeof URL === "undefined") {
      return { filename, sizeBytes: blob.size };
    }

    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    setTimeout(() => {
      try {
        URL.revokeObjectURL(blobUrl);
      } catch {
        // Ignore
      }
    }, 15000);

    return { filename, sizeBytes: blob.size };
  }

  cancelDownload(trackId) {
    const entry = this.activeDownloads.get(String(trackId));
    if (entry?.controller) {
      entry.controller.abort();
      this.activeDownloads.delete(String(trackId));
      this._notify();
    }
  }

  async removeDownload(trackId) {
    await this.init();
    const id = String(trackId);
    const existing = this.downloadedMap.get(id);

    if (this.objectUrlCache.has(id)) {
      try {
        URL.revokeObjectURL(this.objectUrlCache.get(id));
      } catch {
        // Ignore
      }
      this.objectUrlCache.delete(id);
    }

    if (typeof caches !== "undefined") {
      try {
        const audioCache = await caches.open(AUDIO_CACHE_NAME);
        await audioCache.delete(this._audioCacheKey(id));
        if (existing?.url) {
          await audioCache.delete(existing.url);
        }
        const artCache = await caches.open(ARTWORK_CACHE_NAME);
        await artCache.delete(this._artworkCacheKey(id));
      } catch (err) {
        console.warn("[OfflineDownloads] Cache delete error:", err);
      }
    }

    this.downloadedMap.delete(id);
    this._refreshIdSubscribers();
    await this._persistManifest();
    this._notify();
  }

  async clearAllDownloads() {
    await this.init();
    for (const url of this.objectUrlCache.values()) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore
      }
    }
    this.objectUrlCache.clear();

    if (typeof caches !== "undefined") {
      try {
        await caches.delete(AUDIO_CACHE_NAME);
        await caches.delete(ARTWORK_CACHE_NAME);
        await caches.delete(META_CACHE_NAME);
      } catch {
        // Ignore
      }
    }

    try {
      localStorage.removeItem(FALLBACK_META_KEY);
    } catch {
      // Ignore
    }

    this.downloadedMap.clear();
    this._refreshIdSubscribers();
    this._notify();
  }

  /**
   * Resolves a local Blob URL from Cache API if the song has been downloaded offline.
   */
  async getOfflineAudioUrl(track) {
    if (!track || !track.id || typeof caches === "undefined") return null;
    await this.init();
    const id = String(track.id);
    if (!this.downloadedMap.has(id)) return null;

    if (this.objectUrlCache.has(id)) {
      return this.objectUrlCache.get(id);
    }

    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const cachedRes = await cache.match(this._audioCacheKey(id));
      if (cachedRes && cachedRes.type !== "opaque") {
        const blob = await cachedRes.blob();
        const blobUrl = URL.createObjectURL(blob);
        this.objectUrlCache.set(id, blobUrl);
        return blobUrl;
      }
    } catch (err) {
      console.warn("[OfflineDownloads] Failed to read cached audio:", err);
    }
    return null;
  }

  formatBytes(bytes) {
    if (!bytes || bytes <= 0) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
}

export const offlineDownloads = new OfflineDownloadsService();
if (typeof window !== "undefined") {
  offlineDownloads.init();
}
export default offlineDownloads;
