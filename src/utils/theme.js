export const THEME_OPTIONS = [
  {
    id: "obsidian",
    label: "Midnight Dark",
    description: "Deep slate canvas with balanced tonal contrast.",
    swatchBg: "#0B0B0F",
    swatchSurface: "#14141A",
  },
  {
    id: "amoled",
    label: "AMOLED Black",
    description: "True pure black canvas engineered for OLED screens.",
    swatchBg: "#000000",
    swatchSurface: "#0A0A0E",
  },
  {
    id: "light",
    label: "Pure White",
    description: "Clean daylight paper canvas with sharp dark ink.",
    swatchBg: "#FFFFFF",
    swatchSurface: "#F4F5F7",
  },
  {
    id: "system",
    label: "Follow System",
    description: "Automatically follows your OS dark or light mode.",
    swatchBg: "linear-gradient(135deg, #0B0B0F 50%, #FFFFFF 50%)",
    swatchSurface: "#18181D",
  },
];

export const SURFACE_STYLES = [
  {
    id: "simple",
    label: "Simple (Minimal)",
    description: "Clean matte surfaces, crisp hairlines, zero blur overhead.",
  },
  {
    id: "liquid",
    label: "Liquid Glass",
    description: "Translucent refraction, specular rim highlights, and depth blur.",
  },
];

export const GLASS_INTENSITIES = [
  { id: "subtle", label: "Subtle", blurPx: 8 },
  { id: "balanced", label: "Balanced", blurPx: 14 },
  { id: "deep", label: "Deep", blurPx: 20 },
];

export const GLASS_QUALITY_OPTIONS = [
  {
    id: "auto",
    label: "Auto (Adaptive)",
    shortLabel: "Auto",
    description: "Matches your device GPU, memory, and OS transparency preferences.",
  },
  {
    id: "high",
    label: "High Optical",
    shortLabel: "High",
    description: "Directional specular rim, optical refraction, and desktop pointer sheen.",
  },
  {
    id: "balanced",
    label: "Balanced",
    shortLabel: "Balanced",
    description: "10px frosted blur and specular rim without pointer sheen effects.",
  },
  {
    id: "lite",
    label: "Lite (Zero Blur)",
    shortLabel: "Lite",
    description: "Glossy multi-stop bevel glass with zero backdrop blur for budget GPUs.",
  },
];

export const THEME_CYCLE = ["obsidian", "amoled", "light"];

export function getNextThemeInCycle(currentTheme) {
  const idx = THEME_CYCLE.indexOf(currentTheme);
  return THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
}

export const ACCENT_OPTIONS = [
  { id: "emerald", label: "Emerald", hex: "#22C55E", lightHex: "#16A34A", onColor: "#042F1A", onLight: "#FFFFFF" },
  { id: "cobalt", label: "Cobalt", hex: "#3B82F6", lightHex: "#2563EB", onColor: "#FFFFFF", onLight: "#FFFFFF" },
  { id: "violet", label: "Violet", hex: "#8B5CF6", lightHex: "#7C3AED", onColor: "#FFFFFF", onLight: "#FFFFFF" },
  { id: "rose", label: "Rose", hex: "#EC4899", lightHex: "#DB2777", onColor: "#FFFFFF", onLight: "#FFFFFF" },
  { id: "cyan", label: "Cyan", hex: "#06B6D4", lightHex: "#0891B2", onColor: "#042F2E", onLight: "#FFFFFF" },
  { id: "amber", label: "Amber", hex: "#F59E0B", lightHex: "#D97706", onColor: "#1F1200", onLight: "#FFFFFF" },
  { id: "adaptive", label: "Album Sync", hex: "linear-gradient(135deg, #22C55E, #3B82F6, #EC4899)", lightHex: "#16A34A", onColor: "#FFFFFF", onLight: "#FFFFFF" },
];

const VALID_THEMES = new Set(THEME_OPTIONS.map((t) => t.id));
const VALID_SURFACES = new Set(SURFACE_STYLES.map((s) => s.id));
const VALID_INTENSITIES = new Set(GLASS_INTENSITIES.map((g) => g.id));
const VALID_GLASS_QUALITIES = new Set(GLASS_QUALITY_OPTIONS.map((q) => q.id));
const VALID_ACCENTS = new Set(ACCENT_OPTIONS.map((a) => a.id));

export const THEME_META_COLORS = {
  obsidian: "#0B0B0F",
  amoled: "#000000",
  light: "#FFFFFF",
};

export function normalizeTheme(value) {
  return VALID_THEMES.has(value) ? value : "obsidian";
}

export function normalizeSurfaceStyle(value) {
  return VALID_SURFACES.has(value) ? value : "simple";
}

export function normalizeGlassIntensity(value) {
  return VALID_INTENSITIES.has(value) ? value : "balanced";
}

export function normalizeGlassQuality(value) {
  return VALID_GLASS_QUALITIES.has(value) ? value : "auto";
}

/**
 * Heuristic hardware/accessibility detection for Auto glass quality mode.
 */
export function detectGlassTier({ matchMediaFn, navigatorObj } = {}) {
  const mm =
    typeof matchMediaFn === "function"
      ? matchMediaFn
      : typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia.bind(window)
      : null;

  const nav =
    navigatorObj !== undefined
      ? navigatorObj
      : typeof navigator !== "undefined"
      ? navigator
      : null;

  const prefersReducedTransparency = Boolean(
    mm && mm("(prefers-reduced-transparency: reduce)")?.matches
  );
  const prefersReducedMotion = Boolean(
    mm && mm("(prefers-reduced-motion: reduce)")?.matches
  );
  const saveData = Boolean(nav?.connection?.saveData);
  const mem = Number(nav?.deviceMemory);
  const cores = Number(nav?.hardwareConcurrency);
  const hasLowMem = Number.isFinite(mem) && mem > 0 && mem <= 4;
  const hasLowCores = Number.isFinite(cores) && cores > 0 && cores <= 4;

  if (prefersReducedTransparency || saveData || (hasLowMem && hasLowCores)) {
    return "lite";
  }
  if (prefersReducedMotion || hasLowMem || hasLowCores) {
    return "balanced";
  }
  return "high";
}

export function resolveEffectiveGlassTier(glassQuality = "auto", detectOpts) {
  const normalized = normalizeGlassQuality(glassQuality);
  if (normalized === "auto") {
    return detectGlassTier(detectOpts);
  }
  return normalized;
}

/**
 * Syncs motion tier with the effective glass tier and OS reduced-motion setting.
 */
export function resolveEffectiveMotionTier(glassTier = "high", matchMediaFn) {
  const mm =
    typeof matchMediaFn === "function"
      ? matchMediaFn
      : typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia.bind(window)
      : null;

  const prefersReducedMotion = Boolean(
    mm && mm("(prefers-reduced-motion: reduce)")?.matches
  );
  if (prefersReducedMotion || glassTier === "lite") {
    return "lite";
  }
  if (glassTier === "balanced") {
    return "balanced";
  }
  return "high";
}

export function normalizeAccentColor(value) {
  return VALID_ACCENTS.has(value) ? value : "emerald";
}

export function resolveEffectiveTheme(themeSetting, prefersDark = true) {
  const normalized = normalizeTheme(themeSetting);
  if (normalized === "system") {
    return prefersDark ? "obsidian" : "light";
  }
  return normalized;
}

function getContrastTextForHex(hex) {
  if (typeof hex !== "string" || !hex.startsWith("#") || (hex.length !== 7 && hex.length !== 4)) {
    return "#FFFFFF";
  }
  const full =
    hex.length === 4
      ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
      : hex;
  const r = parseInt(full.slice(1, 3), 16);
  const g = parseInt(full.slice(3, 5), 16);
  const b = parseInt(full.slice(5, 7), 16);
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance > 155 ? "#09090B" : "#FFFFFF";
}

export function resolveAccentTokens(accentId, effectiveTheme = "obsidian", dynamicHex = null) {
  const id = normalizeAccentColor(accentId);
  if (id === "adaptive" && dynamicHex && dynamicHex.startsWith("#")) {
    return {
      primary: dynamicHex,
      onPrimary: getContrastTextForHex(dynamicHex),
    };
  }
  const fallback = ACCENT_OPTIONS.find((a) => a.id === (id === "adaptive" ? "emerald" : id)) || ACCENT_OPTIONS[0];
  const isLight = effectiveTheme === "light";
  return {
    primary: isLight ? fallback.lightHex : fallback.hex,
    onPrimary: isLight ? fallback.onLight : fallback.onColor,
  };
}

export function applyThemeToDocument({
  theme = "obsidian",
  surfaceStyle = "simple",
  glassIntensity = "balanced",
  glassQuality = "auto",
  accentColor = "emerald",
  dynamicAccentHex = null,
  artworkContrast = null,
} = {}) {
  if (typeof document === "undefined") return "obsidian";
  const prefersDark =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : true;

  const effective = resolveEffectiveTheme(theme, prefersDark);
  const surface = normalizeSurfaceStyle(surfaceStyle);
  const intensity = normalizeGlassIntensity(glassIntensity);
  const intensityDef = GLASS_INTENSITIES.find((g) => g.id === intensity) || GLASS_INTENSITIES[1];
  const effectiveTier = resolveEffectiveGlassTier(glassQuality);
  const accentTokens = resolveAccentTokens(accentColor, effective, dynamicAccentHex);

  let blurPx = 0;
  if (surface === "liquid") {
    if (effectiveTier === "high") {
      blurPx = intensityDef.blurPx;
    } else if (effectiveTier === "balanced") {
      blurPx = Math.min(10, intensityDef.blurPx);
    } else {
      blurPx = 0;
    }
  }

  const root = document.documentElement;
  const effectiveMotionTier = resolveEffectiveMotionTier(effectiveTier);
  root.dataset.theme = effective;
  root.dataset.surface = surface;
  root.dataset.glass = intensity;
  root.dataset.glassTier = effectiveTier;
  root.dataset.motionTier = effectiveMotionTier;
  root.style.colorScheme = effective === "light" ? "light" : "dark";
  root.style.setProperty("--rb-blur", `${blurPx}px`);
  root.style.setProperty("--rb-primary", accentTokens.primary);
  root.style.setProperty("--rb-on-primary", accentTokens.onPrimary);

  if (artworkContrast && typeof artworkContrast === "object") {
    root.style.setProperty("--rb-scrim-alpha", String(artworkContrast.scrimAlpha ?? 0.4));
    root.style.setProperty("--rb-glass-panel-alpha", String(artworkContrast.panelAlpha ?? 0.56));
    root.style.setProperty("--rb-glass-dock-alpha", String(artworkContrast.dockAlpha ?? 0.64));
  } else {
    root.style.removeProperty("--rb-scrim-alpha");
    root.style.removeProperty("--rb-glass-panel-alpha");
    root.style.removeProperty("--rb-glass-dock-alpha");
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", THEME_META_COLORS[effective] || "#0B0B0F");
  }
  const metaColorScheme = document.querySelector('meta[name="color-scheme"]');
  if (metaColorScheme) {
    metaColorScheme.setAttribute("content", effective === "light" ? "light" : "dark");
  }
  return effective;
}
