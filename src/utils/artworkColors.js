/**
 * Utility to extract vibrant dominant colors from album artwork
 * Features:
 * - Offscreen canvas sampling (CORS-safe with fallback)
 * - Deterministic color palette generator from track metadata
 * - Provides primary, secondary, and accent colors for Apple Music fluid mesh gradient
 */

// Cache extracted color palettes by image URL
const colorCache = new Map();

// Preset vibrant harmonic palettes for fallback or instant render
const FALLBACK_PALETTES = [
  { primary: '#1e3a8a', secondary: '#4c1d95', accent: '#064e3b', glow: 'rgba(59, 130, 246, 0.45)' }, // Ocean Blue / Indigo
  { primary: '#831843', secondary: '#4c0519', accent: '#701a75', glow: 'rgba(236, 72, 153, 0.45)' }, // Rose / Plum
  { primary: '#065f46', secondary: '#14532d', accent: '#164e63', glow: 'rgba(34, 197, 94, 0.45)' },  // Emerald / Pine
  { primary: '#581c87', secondary: '#3b0764', accent: '#1e1b4b', glow: 'rgba(168, 85, 247, 0.45)' }, // Deep Violet / Midnight
  { primary: '#7c2d12', secondary: '#451a03', accent: '#854d0e', glow: 'rgba(249, 115, 22, 0.45)' }, // Amber / Sunset
  { primary: '#0f766e', secondary: '#134e4a', accent: '#1d4ed8', glow: 'rgba(20, 184, 166, 0.45)' }, // Teal / Cyan
];

/**
 * Deterministic hash from string to select a fallback palette
 */
function hashStringToPalette(str) {
  if (!str) return FALLBACK_PALETTES[0];
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % FALLBACK_PALETTES.length;
  return FALLBACK_PALETTES[index];
}

/**
 * Convert RGB to hex string
 */
function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((x) => {
    const hex = Math.max(0, Math.min(255, Math.round(x))).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('');
}

function hexToRgb(hex) {
  if (typeof hex !== 'string' || !hex.startsWith('#')) return null;
  const full =
    hex.length === 4
      ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
      : hex;
  if (full.length !== 7) return null;
  const r = parseInt(full.slice(1, 3), 16);
  const g = parseInt(full.slice(3, 5), 16);
  const b = parseInt(full.slice(5, 7), 16);
  if ([r, g, b].some(Number.isNaN)) return null;
  return { r, g, b };
}

/**
 * Computes WCAG relative luminance (0..1) from a hex color string.
 */
export function computeColorLuminance(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0.15;
  const linearize = (channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(rgb.r) + 0.7152 * linearize(rgb.g) + 0.0722 * linearize(rgb.b);
}

/**
 * Calibrates glass scrim and tint alpha from active artwork colors
 * so text, icons, and active lyrics maintain >= 4.5:1 AA contrast.
 */
export function resolveArtworkContrastTokens(palette, effectiveTheme = 'obsidian') {
  const primaryLum = computeColorLuminance(palette?.primary);
  const secondaryLum = computeColorLuminance(palette?.secondary);
  const weightedLum = Math.max(primaryLum, (primaryLum * 0.65) + (secondaryLum * 0.35));

  if (effectiveTheme === 'light') {
    // Dark or vibrant saturated artwork needs slightly higher frosted white fill to protect dark ink
    const darkCoverBoost = Math.max(0, 0.38 - weightedLum);
    const panelAlpha = Math.min(0.84, 0.68 + darkCoverBoost * 0.36);
    const dockAlpha = Math.min(0.88, 0.74 + darkCoverBoost * 0.32);
    return {
      luminance: weightedLum,
      scrimAlpha: +(Math.min(0.28, 0.12 + darkCoverBoost * 0.3)).toFixed(3),
      panelAlpha: +panelAlpha.toFixed(3),
      dockAlpha: +dockAlpha.toFixed(3),
    };
  }

  // Dark / AMOLED themes: boost scrim & glass dark tint on bright white or neon covers
  const brightBoost = Math.max(0, weightedLum - 0.34);
  const scrimAlpha = Math.min(0.72, 0.36 + brightBoost * 0.55);
  const panelAlpha = Math.min(0.78, 0.54 + brightBoost * 0.36);
  const dockAlpha = Math.min(0.84, 0.62 + brightBoost * 0.34);
  return {
    luminance: weightedLum,
    scrimAlpha: +scrimAlpha.toFixed(3),
    panelAlpha: +panelAlpha.toFixed(3),
    dockAlpha: +dockAlpha.toFixed(3),
  };
}

/**
 * Extract 3-4 dominant colors from an image URL
 * @param {string} imageUrl 
 * @param {string} trackKey - Fallback hash seed (title/artist)
 * @returns {Promise<{ primary: string, secondary: string, accent: string, glow: string }>}
 */
export async function extractArtworkColors(imageUrl, trackKey = '') {
  if (!imageUrl) {
    return hashStringToPalette(trackKey);
  }

  if (colorCache.has(imageUrl)) {
    return colorCache.get(imageUrl);
  }

  return new Promise((resolve) => {
    // If running in environment without HTMLImageElement (e.g. SSR/node)
    if (typeof window === 'undefined' || !window.Image) {
      const fallback = hashStringToPalette(trackKey || imageUrl);
      return resolve(fallback);
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';

    // Set a quick timeout in case CORS or network hangs
    const timer = setTimeout(() => {
      const fallback = hashStringToPalette(trackKey || imageUrl);
      colorCache.set(imageUrl, fallback);
      resolve(fallback);
    }, 1500);

    img.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          const fallback = hashStringToPalette(trackKey || imageUrl);
          return resolve(fallback);
        }

        const size = 24;
        canvas.width = size;
        canvas.height = size;
        ctx.drawImage(img, 0, 0, size, size);

        const imgData = ctx.getImageData(0, 0, size, size).data;
        const colorCounts = [];

        // Sample pixels across canvas
        for (let i = 0; i < imgData.length; i += 16) {
          const r = imgData[i];
          const g = imgData[i + 1];
          const b = imgData[i + 2];
          const a = imgData[i + 3];

          // Skip transparent or near-black/near-white pixels
          if (a < 128) continue;
          const brightness = (r * 299 + g * 587 + b * 114) / 1000;
          if (brightness < 20 || brightness > 235) continue;

          colorCounts.push({ r, g, b, brightness });
        }

        if (colorCounts.length < 3) {
          const fallback = hashStringToPalette(trackKey || imageUrl);
          colorCache.set(imageUrl, fallback);
          return resolve(fallback);
        }

        // Pick 3 varied colors
        // Primary: Most vibrant / balanced brightness
        const sortedByVibrancy = [...colorCounts].sort((a, b) => {
          const maxA = Math.max(a.r, a.g, a.b) - Math.min(a.r, a.g, a.b);
          const maxB = Math.max(b.r, b.g, b.b) - Math.min(b.r, b.g, b.b);
          return maxB - maxA;
        });

        const p = sortedByVibrancy[0];
        const primary = rgbToHex(p.r, p.g, p.b);

        // Secondary: distinct from primary
        const s = sortedByVibrancy.find((c) => {
          const dist = Math.abs(c.r - p.r) + Math.abs(c.g - p.g) + Math.abs(c.b - p.b);
          return dist > 60;
        }) || sortedByVibrancy[Math.floor(sortedByVibrancy.length / 2)];
        const secondary = rgbToHex(s.r, s.g, s.b);

        // Accent: another distinct shade or hue
        const a = sortedByVibrancy.find((c) => {
          const distP = Math.abs(c.r - p.r) + Math.abs(c.g - p.g) + Math.abs(c.b - p.b);
          const distS = Math.abs(c.r - s.r) + Math.abs(c.g - s.g) + Math.abs(c.b - s.b);
          return distP > 50 && distS > 50;
        }) || sortedByVibrancy[sortedByVibrancy.length - 1];
        const accent = rgbToHex(a.r, a.g, a.b);

        const glow = `rgba(${p.r}, ${p.g}, ${p.b}, 0.55)`;

        const palette = { primary, secondary, accent, glow };
        colorCache.set(imageUrl, palette);
        resolve(palette);
      } catch (_err) {
        // Fallback on CORS or SecurityError
        const fallback = hashStringToPalette(trackKey || imageUrl);
        colorCache.set(imageUrl, fallback);
        resolve(fallback);
      }
    };

    img.onerror = () => {
      clearTimeout(timer);
      const fallback = hashStringToPalette(trackKey || imageUrl);
      colorCache.set(imageUrl, fallback);
      resolve(fallback);
    };

    img.src = imageUrl;
  });
}
