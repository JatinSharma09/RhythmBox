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
  { id: "balanced", label: "Balanced", blurPx: 20 },
  { id: "deep", label: "Deep", blurPx: 40 },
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
  accentColor = "emerald",
  dynamicAccentHex = null,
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
  const accentTokens = resolveAccentTokens(accentColor, effective, dynamicAccentHex);

  const root = document.documentElement;
  root.dataset.theme = effective;
  root.dataset.surface = surface;
  root.dataset.glass = intensity;
  root.style.colorScheme = effective === "light" ? "light" : "dark";
  root.style.setProperty("--rb-blur", `${surface === "liquid" ? intensityDef.blurPx : 0}px`);
  root.style.setProperty("--rb-primary", accentTokens.primary);
  root.style.setProperty("--rb-on-primary", accentTokens.onPrimary);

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
