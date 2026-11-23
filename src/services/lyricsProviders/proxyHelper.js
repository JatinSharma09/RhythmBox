/**
 * Lyrics Proxy Helper
 * Documented extension point for VITE_LYRICS_PROXY_URL
 * Allows routing requests to non-CORS or protected endpoints through a user-configured proxy
 */

export function getLyricsProxyUrl() {
  return import.meta.env.VITE_LYRICS_PROXY_URL || '';
}

/**
 * Check if a CORS proxy is configured for external APIs
 */
export function isProxyConfigured() {
  return Boolean(getLyricsProxyUrl());
}

/**
 * Wraps a target URL with the proxy URL if configured
 * @param {string} targetUrl 
 * @returns {string}
 */
export function buildProxiedUrl(targetUrl) {
  const proxy = getLyricsProxyUrl();
  if (!proxy) return targetUrl;
  const separator = proxy.includes('?') ? '&' : '?';
  return `${proxy}${separator}url=${encodeURIComponent(targetUrl)}`;
}
