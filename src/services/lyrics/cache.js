/**
 * Lyrics Cache with IndexedDB primary storage and localStorage fallback
 * Features:
 * - Keyed by artist|title|album|duration
 * - Capped at 300 entries, evicting oldest first (LRU)
 * - Transparent bypass for refresh requests
 */

const DB_NAME = 'rhythmbox_lyrics_db';
const DB_VERSION = 1;
const STORE_NAME = 'lyrics_cache';
const MAX_ENTRIES = 300;
const LOCAL_STORAGE_PREFIX = 'rhythmbox_lyric_';
const INDEX_KEY = 'rhythmbox_lyrics_index';

// In-memory cache for ultra-fast single session lookups
const memoryCache = new Map();

/**
 * Open IndexedDB database
 */
function openDb() {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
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
 * Retrieve cached lyrics
 */
export async function getCachedLyrics(key) {
  if (!key) return null;

  // 1. Memory cache check
  if (memoryCache.has(key)) {
    return memoryCache.get(key);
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

      if (entry && entry.data) {
        memoryCache.set(key, entry.data);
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
      memoryCache.set(key, parsed.data);
      return parsed.data;
    }
  } catch {
    // Ignore localStorage read errors
  }

  return null;
}

/**
 * Store lyrics with 300 entries cap (LRU eviction)
 */
export async function setCachedLyrics(key, data) {
  if (!key || !data) return;

  const now = Date.now();
  memoryCache.set(key, data);

  // 1. Try IndexedDB
  const db = await openDb();
  if (db) {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ key, data, updatedAt: now });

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

  // 2. LocalStorage Fallback with LRU
  try {
    let index = [];
    try {
      index = JSON.parse(localStorage.getItem(INDEX_KEY) || '[]');
    } catch {
      index = [];
    }

    // Add or update entry
    index = index.filter((k) => k.key !== key);
    index.push({ key, updatedAt: now });

    // Evict oldest if exceeded
    while (index.length > MAX_ENTRIES) {
      const oldest = index.shift();
      if (oldest) {
        localStorage.removeItem(`${LOCAL_STORAGE_PREFIX}${oldest.key}`);
      }
    }

    localStorage.setItem(INDEX_KEY, JSON.stringify(index));
    localStorage.setItem(`${LOCAL_STORAGE_PREFIX}${key}`, JSON.stringify({ data, updatedAt: now }));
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
    localStorage.setItem(INDEX_KEY, JSON.stringify(index.filter((i) => i.key !== key)));
  } catch {
    // Ignore localStorage delete error
  }
}
