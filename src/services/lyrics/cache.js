/**
 * Lyrics Cache with singleton IndexedDB primary storage and localStorage fallback
 * Features:
 * - Keyed by artist|title|album|duration
 * - Schema versioning (`CACHE_SCHEMA_VERSION`) to invalidate stale parser entries
 * - Singleton IndexedDB connection (resets on close/error)
 * - Bounded in-memory LRU cache (100 entries) + persisted LRU cap (300 entries)
 * - Session negative cache (10 min TTL, bypassed on refresh)
 * - Per-track lyrics preferences (syncOffsetMs, preferredProvider) capped at 250 entries
 */

export const CACHE_SCHEMA_VERSION = 2;

const DB_NAME = 'rhythmbox_lyrics_db';
const DB_VERSION = 1;
const STORE_NAME = 'lyrics_cache';
const MAX_ENTRIES = 300;
const MEMORY_CACHE_MAX = 100;
const NEGATIVE_CACHE_MAX = 100;
const NEGATIVE_CACHE_TTL_MS = 10 * 60 * 1000;
const LOCAL_STORAGE_PREFIX = 'rhythmbox_lyric_';
const INDEX_KEY = 'rhythmbox_lyrics_index';
const TRACK_PREFS_KEY = 'rhythmbox_lyrics_track_prefs';
const TRACK_PREFS_MAX = 250;

// In-memory LRU caches
const memoryCache = new Map();
const negativeCache = new Map();

// Singleton IndexedDB connection promise
let dbPromise = null;

function touchMapLru(map, key, value, maxSize) {
  if (map.has(key)) {
    map.delete(key);
  }
  map.set(key, value);
  while (map.size > maxSize) {
    const oldestKey = map.keys().next().value;
    map.delete(oldestKey);
  }
}

/**
 * Open or reuse the singleton IndexedDB database connection
 */
function openDb() {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }

  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onclose = () => {
          dbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

/**
 * Construct canonical cache key
 */
export function buildCacheKey(artist, title, album = '', duration = 0) {
  const norm = (s) => String(s || '').trim().toLowerCase();
  const durSec = Math.round(Number(duration) || 0);
  return `${norm(artist)}|${norm(title)}|${norm(album)}|${durSec}`;
}

/**
 * Negative cache helpers (prevents hammering fallback providers for missing tracks)
 */
export function isNegativelyCached(key) {
  if (!key || !negativeCache.has(key)) return false;
  const expiresAt = negativeCache.get(key);
  if (Date.now() >= expiresAt) {
    negativeCache.delete(key);
    return false;
  }
  return true;
}

export function setNegativeCache(key) {
  if (!key) return;
  touchMapLru(negativeCache, key, Date.now() + NEGATIVE_CACHE_TTL_MS, NEGATIVE_CACHE_MAX);
}

export function clearNegativeCache(key) {
  if (!key) return;
  negativeCache.delete(key);
}

function isValidSchemaEntry(entry) {
  return Boolean(entry && entry.schemaVersion === CACHE_SCHEMA_VERSION && entry.data);
}

function touchLocalStorageIndex(key, now) {
  try {
    let index = [];
    try {
      index = JSON.parse(localStorage.getItem(INDEX_KEY) || '[]');
      if (!Array.isArray(index)) index = [];
    } catch {
      index = [];
    }
    index = index.filter((item) => item && item.key !== key);
    index.push({ key, updatedAt: now });
    while (index.length > MAX_ENTRIES) {
      const oldest = index.shift();
      if (oldest?.key) {
        localStorage.removeItem(`${LOCAL_STORAGE_PREFIX}${oldest.key}`);
      }
    }
    localStorage.setItem(INDEX_KEY, JSON.stringify(index));
  } catch {
    // Ignore localStorage quota/availability errors
  }
}

/**
 * Retrieve cached lyrics (enforces CACHE_SCHEMA_VERSION and updates LRU timestamps)
 */
export async function getCachedLyrics(key) {
  if (!key) return null;

  // 1. Bounded in-memory LRU cache check
  if (memoryCache.has(key)) {
    const cached = memoryCache.get(key);
    touchMapLru(memoryCache, key, cached, MEMORY_CACHE_MAX);
    return cached;
  }

  // 2. IndexedDB check
  const db = await openDb();
  if (db) {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      const entry = await new Promise((res) => {
        req.onsuccess = () => res(req.result);
        req.onerror = () => res(null);
      });

      if (isValidSchemaEntry(entry)) {
        touchMapLru(memoryCache, key, entry.data, MEMORY_CACHE_MAX);
        // Touch updatedAt asynchronously for true LRU eviction
        try {
          const touchTx = db.transaction(STORE_NAME, 'readwrite');
          touchTx.objectStore(STORE_NAME).put({
            key,
            data: entry.data,
            schemaVersion: CACHE_SCHEMA_VERSION,
            updatedAt: Date.now(),
          });
        } catch {
          // Ignore touch failure
        }
        return entry.data;
      }
    } catch (e) {
      console.warn('IndexedDB read failed, falling back:', e);
    }
  }

  // 3. LocalStorage fallback
  try {
    const raw = localStorage.getItem(`${LOCAL_STORAGE_PREFIX}${key}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isValidSchemaEntry(parsed)) {
        touchMapLru(memoryCache, key, parsed.data, MEMORY_CACHE_MAX);
        touchLocalStorageIndex(key, Date.now());
        return parsed.data;
      }
      // Remove stale schema entry
      localStorage.removeItem(`${LOCAL_STORAGE_PREFIX}${key}`);
    }
  } catch {
    // Ignore localStorage read errors
  }

  return null;
}

/**
 * Store lyrics with schema version and 300-entry LRU cap
 */
export async function setCachedLyrics(key, data) {
  if (!key || !data) return;

  const now = Date.now();
  negativeCache.delete(key);
  touchMapLru(memoryCache, key, data, MEMORY_CACHE_MAX);

  // 1. Try IndexedDB
  const db = await openDb();
  if (db) {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({
        key,
        data,
        schemaVersion: CACHE_SCHEMA_VERSION,
        updatedAt: now,
      });

      // Evict oldest if > MAX_ENTRIES
      const countReq = store.count();
      countReq.onsuccess = () => {
        if (countReq.result > MAX_ENTRIES) {
          const index = store.index('updatedAt');
          const cursorReq = index.openCursor();
          let toDelete = countReq.result - MAX_ENTRIES;

          cursorReq.onsuccess = (e) => {
            const cursor = e.target.result;
            if (cursor && toDelete > 0) {
              store.delete(cursor.primaryKey);
              toDelete--;
              cursor.continue();
            }
          };
        }
      };
      return;
    } catch (e) {
      console.warn('IndexedDB write failed, falling back:', e);
    }
  }

  // 2. LocalStorage fallback with LRU
  try {
    touchLocalStorageIndex(key, now);
    localStorage.setItem(
      `${LOCAL_STORAGE_PREFIX}${key}`,
      JSON.stringify({ data, schemaVersion: CACHE_SCHEMA_VERSION, updatedAt: now })
    );
  } catch {
    // LocalStorage quota exceeded or unavailable
  }
}

/**
 * Delete a specific cached item
 */
export async function removeCachedLyrics(key) {
  if (!key) return;
  memoryCache.delete(key);
  negativeCache.delete(key);

  const db = await openDb();
  if (db) {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
    } catch {
      // Ignore DB delete error
    }
  }

  try {
    localStorage.removeItem(`${LOCAL_STORAGE_PREFIX}${key}`);
    const index = JSON.parse(localStorage.getItem(INDEX_KEY) || '[]');
    if (Array.isArray(index)) {
      localStorage.setItem(INDEX_KEY, JSON.stringify(index.filter((i) => i && i.key !== key)));
    }
  } catch {
    // Ignore localStorage delete error
  }
}

function readTrackPrefsList() {
  try {
    const raw = localStorage.getItem(TRACK_PREFS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((e) => e && typeof e.key === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Retrieve per-track lyrics preferences ({ syncOffsetMs, preferredProvider })
 */
export function getTrackLyricsPrefs(trackKey) {
  if (!trackKey) return null;
  const list = readTrackPrefsList();
  const entry = list.find((item) => item.key === trackKey);
  if (!entry) return null;
  return {
    syncOffsetMs: Number.isFinite(Number(entry.syncOffsetMs)) ? Number(entry.syncOffsetMs) : 0,
    preferredProvider: entry.preferredProvider || null,
  };
}

/**
 * Persist per-track lyrics preferences in a capped LRU list (max 250 tracks)
 */
export function setTrackLyricsPrefs(trackKey, prefs = {}) {
  if (!trackKey || typeof prefs !== 'object' || prefs === null) return;
  try {
    const list = readTrackPrefsList();
    const existing = list.find((item) => item.key === trackKey) || {};
    const nextEntry = {
      key: trackKey,
      syncOffsetMs:
        prefs.syncOffsetMs !== undefined
          ? Math.max(-10000, Math.min(10000, Math.round(Number(prefs.syncOffsetMs) || 0)))
          : Number.isFinite(Number(existing.syncOffsetMs))
          ? Number(existing.syncOffsetMs)
          : 0,
      preferredProvider:
        prefs.preferredProvider !== undefined
          ? prefs.preferredProvider || null
          : existing.preferredProvider || null,
      updatedAt: Date.now(),
    };

    const filtered = list.filter((item) => item.key !== trackKey);
    filtered.push(nextEntry);
    while (filtered.length > TRACK_PREFS_MAX) {
      filtered.shift();
    }

    localStorage.setItem(TRACK_PREFS_KEY, JSON.stringify(filtered));
  } catch {
    // Ignore localStorage quota/availability errors
  }
}

/**
 * Reset in-memory caches and singleton DB handle (primarily for unit tests)
 */
export function clearMemoryCaches() {
  memoryCache.clear();
  negativeCache.clear();
  dbPromise = null;
}

export function getMemoryCacheSize() {
  return memoryCache.size;
}
