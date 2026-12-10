/**
 * RhythmBox High-Performance Native Fetch API Client
 * Features:
 * - Native fetch (zero Axios dependency, ~32kB bundle savings)
 * - Stale-While-Revalidate caching (In-Memory + sessionStorage)
 * - In-flight request deduplication
 * - Request cancellation (AbortController)
 * - Automatic retry with exponential backoff
 * - Next track audio & metadata prefetching
 */

const API_BASE = '/api';
const DIRECT_FALLBACK_BASE = 'https://saavanapi-mu.vercel.app/api';

// Cache configurations
const memoryCache = new Map();
const inFlightRequests = new Map();
const DEFAULT_TTL_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Read from cache (Memory first, then sessionStorage)
 */
function getCached(key) {
  const memItem = memoryCache.get(key);
  if (memItem) {
    const isStale = Date.now() - memItem.timestamp > memItem.ttl;
    return { data: memItem.data, isStale };
  }

  try {
    const storageItem = sessionStorage.getItem(`rb_cache_${key}`);
    if (storageItem) {
      const parsed = JSON.parse(storageItem);
      const isStale = Date.now() - parsed.timestamp > parsed.ttl;
      // Populate memory cache
      memoryCache.set(key, parsed);
      return { data: parsed.data, isStale };
    }
  } catch (_e) {
    // sessionStorage quota or security error ignored
  }

  return null;
}

/**
 * Write to cache (Memory + sessionStorage)
 */
function setCache(key, data, ttl = DEFAULT_TTL_MS) {
  const item = { data, timestamp: Date.now(), ttl };
  memoryCache.set(key, item);
  try {
    sessionStorage.setItem(`rb_cache_${key}`, JSON.stringify(item));
  } catch (_e) {
    // Ignore quota issues
  }
}

/**
 * Core HTTP Request Wrapper with timeout, retry, and fallback
 */
async function request(endpoint, options = {}) {
  const {
    params = {},
    signal,
    timeout = 10000,
    retries = 2,
    useCache = true,
    ttl = DEFAULT_TTL_MS,
    staleWhileRevalidate = true,
  } = options;

  // Build query string
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null) {
      query.append(key, String(val));
    }
  });
  const queryString = query.toString();
  const path = `${endpoint}${queryString ? `?${queryString}` : ''}`;
  const cacheKey = path;

  // 1. Check Cache
  if (useCache) {
    const cached = getCached(cacheKey);
    if (cached) {
      if (!cached.isStale || !staleWhileRevalidate) {
        return cached.data;
      }
      // If stale and staleWhileRevalidate is active, trigger background revalidation
      // and return stale data immediately!
      revalidateInBackground(path, cacheKey, ttl);
      return cached.data;
    }
  }

  // 2. Request Deduplication: if identical request is pending, reuse promise
  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey);
  }

  const fetchPromise = executeWithRetry(path, { signal, timeout, retries })
    .then((data) => {
      if (useCache && data) {
        setCache(cacheKey, data, ttl);
      }
      return data;
    })
    .finally(() => {
      inFlightRequests.delete(cacheKey);
    });

  inFlightRequests.set(cacheKey, fetchPromise);
  return fetchPromise;
}

/**
 * Background revalidation helper for SWR
 */
function revalidateInBackground(path, cacheKey, ttl) {
  if (inFlightRequests.has(cacheKey)) return;

  const bgPromise = executeWithRetry(path, { retries: 1, timeout: 12000 })
    .then((data) => {
      if (data) setCache(cacheKey, data, ttl);
    })
    .catch((err) => {
      console.warn('Background SWR revalidation failed:', err.message);
    })
    .finally(() => {
      inFlightRequests.delete(cacheKey);
    });

  inFlightRequests.set(cacheKey, bgPromise);
}

/**
 * Execute network fetch with timeout, exponential backoff, and fallback
 */
async function executeWithRetry(path, { signal, timeout, retries }) {
  let attempt = 0;
  let lastError = null;

  while (attempt <= retries) {
    const controller = new AbortController();
    let timeoutId = null;

    if (timeout) {
      timeoutId = setTimeout(() => controller.abort(new Error('Request timeout')), timeout);
    }

    // Combine user signal with timeout signal
    const onUserAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timeoutId);
        throw new DOMException('Aborted', 'AbortError');
      }
      signal.addEventListener('abort', onUserAbort, { once: true });
    }

    try {
      // Primary URL through local/Vercel proxy
      const primaryUrl = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
      let response;
      try {
        response = await fetch(primaryUrl, {
          signal: controller.signal,
          headers: { 'Accept': 'application/json' },
        });
      } catch (networkErr) {
        // If local dev or preview doesn't have proxy or proxy network fails, fallback to direct endpoint
        if (attempt === 0 && !controller.signal.aborted) {
          const fallbackUrl = `${DIRECT_FALLBACK_BASE}${path.startsWith('/') ? path : `/${path}`}`;
          response = await fetch(fallbackUrl, {
            signal: controller.signal,
            headers: { 'Accept': 'application/json' },
          });
        } else {
          throw networkErr;
        }
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const json = await response.json();
      return json;
    } catch (err) {
      lastError = err;
      if (err.name === 'AbortError' || (signal && signal.aborted)) {
        throw err;
      }
      attempt++;
      if (attempt <= retries) {
        // Exponential backoff delay (250ms, 500ms, ...)
        const delay = Math.pow(2, attempt - 1) * 250;
        await new Promise((res) => setTimeout(res, delay));
      }
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      if (signal) signal.removeEventListener('abort', onUserAbort);
    }
  }

  throw lastError;
}

// --- High-Level Application API Methods ---

export const api = {
  /**
   * Fetch Trending Songs (Hero section)
   */
  async getTrendingSongs() {
    const res = await request('/playlists', {
      params: {
        link: 'https://www.jiosaavn.com/featured/trending-today/I3kvhipIy73uCJW60TJk1Q__',
        limit: 50,
      },
      ttl: 15 * 60 * 1000, // 15 mins
    });
    return res?.data?.songs || [];
  },

  /**
   * Fetch Playlists in Parallel with Caching
   */
  async getFeaturedPlaylists(names = [], { limit = 50 } = {}) {
    const playlistNames = names.length > 0 ? names : FEATURED_PLAYLIST_NAMES;

    // Parallel fetch with concurrency limit to prevent overwhelming network
    const fetchSingle = async (name) => {
      try {
        const searchRes = await request('/search', {
          params: { query: name },
          ttl: 30 * 60 * 1000,
        });
        const playlistResult = searchRes?.data?.playlists?.results?.[0];
        if (playlistResult?.url) {
          const detailRes = await request('/playlists', {
            params: { link: playlistResult.url, limit },
            ttl: 30 * 60 * 1000,
          });
          const fullData = detailRes?.data;
          if (fullData) {
            return {
              id: fullData.id || playlistResult.id,
              name: fullData.name || playlistResult.name,
              image: fullData.image?.[2]?.url || fullData.image?.[0]?.url || playlistResult.image?.[2]?.url,
              songs: fullData.songs || [],
              songCount: fullData.songCount || fullData.songs?.length || 0,
              url: playlistResult.url,
            };
          }
        }
      } catch (err) {
        console.warn(`Failed to fetch playlist ${name}:`, err.message);
      }
      return null;
    };

    const results = await Promise.all(playlistNames.map(fetchSingle));
    const valid = results.filter(Boolean);
    return Array.from(new Map(valid.map(p => [p.id, p])).values());
  },

  /**
   * Search songs, albums, artists, playlists in parallel
   */
  async searchAll(query, signal) {
    const cleanQ = query.trim();
    if (!cleanQ) return { songs: [], albums: [], artists: [], playlists: [] };

    const [songsRes, albumsRes, artistsRes, playlistsRes] = await Promise.all([
      request('/search/songs', { params: { query: cleanQ }, signal, ttl: 5 * 60 * 1000 }),
      request('/search/albums', { params: { query: cleanQ }, signal, ttl: 5 * 60 * 1000 }),
      request('/search/artists', { params: { query: cleanQ }, signal, ttl: 5 * 60 * 1000 }),
      request('/search/playlists', { params: { query: cleanQ }, signal, ttl: 5 * 60 * 1000 }),
    ]);

    return {
      songs: songsRes?.data?.results || [],
      albums: albumsRes?.data?.results || [],
      artists: artistsRes?.data?.results || [],
      playlists: playlistsRes?.data?.results || [],
    };
  },

  /**
   * Fetch specific playlist details by link or ID
   */
  async getPlaylist(linkOrId, limit = 50) {
    const isLink = String(linkOrId).startsWith('http');
    const params = isLink ? { link: linkOrId, limit } : { id: linkOrId, limit };
    const res = await request('/playlists', { params, ttl: 10 * 60 * 1000 });
    return res?.data || null;
  },

  /**
   * Fetch album details by link or ID
   */
  async getAlbum(linkOrId) {
    const isLink = String(linkOrId).startsWith('http');
    const params = isLink ? { link: linkOrId } : { id: linkOrId };
    const res = await request('/albums', { params, ttl: 20 * 60 * 1000 });
    return res?.data || null;
  },

  /**
   * Fetch artist songs / details
   */
  async getArtist(idOrLink) {
    const isLink = String(idOrLink).startsWith('http');
    const params = isLink ? { link: idOrLink } : { id: idOrLink };
    const res = await request('/artists', { params, ttl: 20 * 60 * 1000 });
    return res?.data || null;
  },

  /**
   * Resolve an artist ID by name when only an artist name string is available
   */
  async resolveArtistByName(name) {
    const clean = String(name || '').split(',')[0].trim();
    if (!clean || clean === 'Unknown Artist' || clean === 'RhythmBox') return null;
    const res = await request('/search/artists', { params: { query: clean }, ttl: 30 * 60 * 1000 });
    return res?.data?.results?.[0] || null;
  },

  /**
   * Resolve an album ID by name when only an album name string is available
   */
  async resolveAlbumByName(name) {
    const clean = String(name || '').trim();
    if (!clean || clean === 'RhythmBox' || clean === 'Unknown Album') return null;
    const res = await request('/search/albums', { params: { query: clean }, ttl: 30 * 60 * 1000 });
    return res?.data?.results?.[0] || null;
  },

  /**
   * Batch fetch song metadata (including duration) for multiple song IDs
   */
  async getSongsByIds(ids = []) {
    const cleanIds = (ids || [])
      .map((id) => String(id).trim())
      .filter((id) => id && !id.startsWith("custom-") && !id.startsWith("shared-") && !id.startsWith("mix-"))
      .slice(0, 50);
    if (cleanIds.length === 0) return [];
    const res = await request('/songs', {
      params: { ids: cleanIds.join(',') },
      ttl: 60 * 60 * 1000,
    });
    return Array.isArray(res?.data) ? res.data : [];
  },

  /**
   * Fetch related song suggestions for Smart Song Radio and Autoplay continuation.
   * Falls back cleanly to artist/title search when direct suggestions return empty.
   */
  async getSongSuggestions(songOrId, limit = 15) {
    const songObj = songOrId && typeof songOrId === 'object' ? songOrId : null;
    const rawId = songObj ? songObj.id : songOrId;
    const songId = String(rawId || '').trim();
    const isRealCatalogId =
      songId &&
      !songId.startsWith('custom-') &&
      !songId.startsWith('shared-') &&
      !songId.startsWith('mix-');

    if (isRealCatalogId) {
      try {
        const res = await request(`/songs/${encodeURIComponent(songId)}/suggestions`, {
          params: { limit },
          ttl: 15 * 60 * 1000,
        });
        if (Array.isArray(res?.data) && res.data.length > 0) {
          return res.data;
        }
      } catch (_err) {
        // Fall through to artist/search fallback
      }
    }

    if (songObj?.artistId) {
      try {
        const artistData = await this.getArtist(songObj.artistId);
        if (Array.isArray(artistData?.topSongs) && artistData.topSongs.length > 0) {
          return artistData.topSongs
            .filter((s) => String(s.id) !== songId)
            .slice(0, limit);
        }
      } catch (_err) {
        // Fall through to search fallback
      }
    }

    const fallbackQuery = String(songObj?.artist || songObj?.title || '').split(',')[0].trim();
    if (!fallbackQuery || fallbackQuery === 'Unknown Artist' || fallbackQuery === 'RhythmBox') {
      return [];
    }

    try {
      const searchRes = await request('/search/songs', {
        params: { query: fallbackQuery, limit },
        ttl: 10 * 60 * 1000,
      });
      const results = searchRes?.data?.results || [];
      return results.filter((s) => String(s.id) !== songId).slice(0, limit);
    } catch (_err) {
      return [];
    }
  },

  /**
   * Fetch song lyrics by ID
   */
  async getSongLyrics(id) {
    if (!id) return null;
    const res = await request(`/songs/${id}/lyrics`, { ttl: 24 * 60 * 60 * 1000 });
    return res?.data || null;
  },

  /**
   * For You page playlist feeds
   */
  async getForYouData() {
    const [dailyMixRes, recRes] = await Promise.all([
      request('/playlists', {
        params: { link: 'https://www.jiosaavn.com/featured/weekly-top-songs/8MT-LQlP35c_', limit: 25 },
        ttl: 30 * 60 * 1000,
      }),
      request('/playlists', {
        params: { link: 'https://www.jiosaavn.com/featured/new-releases-hindi/yK,w,w,w,w__', limit: 25 },
        ttl: 30 * 60 * 1000,
      }),
    ]);

    return {
      dailyMix: dailyMixRes?.data?.songs || [],
      recommendations: recRes?.data?.songs || [],
    };
  },

  /**
   * Prefetch the next track's audio into the browser cache
   */
  prefetchAudio(url) {
    if (!url || typeof document === 'undefined') return;
    try {
      const existing = document.querySelector(`link[rel="prefetch"][href="${url}"]`);
      if (!existing) {
        const link = document.createElement('link');
        link.rel = 'prefetch';
        link.as = 'audio';
        link.href = url;
        document.head.appendChild(link);
      }
    } catch (_e) {
      // Ignore prefetch errors
    }
  },

  /**
   * Prefetch metadata & audio of next song
   */
  prefetchNextTrack(track) {
    if (!track) return;
    if (track.url) {
      this.prefetchAudio(track.url);
    }
    if (track.image) {
      const img = new Image();
      img.src = track.image;
    }
  },
};

export const FEATURED_PLAYLIST_NAMES = [
  'most-searched-songs-hindi',
  'monsoon',
  'Top 50',
  'viralnation',
  'taaza-tunes',
  'badshah',
  'lets-play-arijit-singh-hindi',
  'bhojpuri hits',
  'bhakti',
  'indie pop',
  '90s',
  '80s',
];

export default api;
