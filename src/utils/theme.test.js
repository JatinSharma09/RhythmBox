import { describe, it, expect } from "vitest";
import {
  normalizeTheme,
  normalizeSurfaceStyle,
  normalizeGlassIntensity,
  normalizeGlassQuality,
  normalizeAccentColor,
  detectGlassTier,
  resolveEffectiveGlassTier,
  resolveEffectiveMotionTier,
  GLASS_INTENSITIES,
  resolveEffectiveTheme,
  resolveAccentTokens,
} from "./theme";
import { computeColorLuminance, resolveArtworkContrastTokens } from "./artworkColors";

describe("theme & customization utilities", () => {
  it("normalizes unknown theme, surface, blur, quality, and accent values safely", () => {
    expect(normalizeTheme("amoled")).toBe("amoled");
    expect(normalizeTheme("light")).toBe("light");
    expect(normalizeTheme("invalid")).toBe("obsidian");

    expect(normalizeSurfaceStyle("liquid")).toBe("liquid");
    expect(normalizeSurfaceStyle("bad")).toBe("simple");

    expect(normalizeGlassIntensity("deep")).toBe("deep");
    expect(normalizeGlassIntensity("none")).toBe("balanced");
    expect(GLASS_INTENSITIES.find((g) => g.id === "deep")?.blurPx).toBeLessThanOrEqual(20);

    expect(normalizeGlassQuality("auto")).toBe("auto");
    expect(normalizeGlassQuality("lite")).toBe("lite");
    expect(normalizeGlassQuality("ultra-bogus")).toBe("auto");

    expect(normalizeAccentColor("cobalt")).toBe("cobalt");
    expect(normalizeAccentColor("adaptive")).toBe("adaptive");
    expect(normalizeAccentColor("neon-pink")).toBe("emerald");
  });

  it("detects adaptive glass tier accurately from OS and hardware signals", () => {
    const mkMatchMedia = (active = []) => (query) => ({
      matches: active.includes(query),
    });

    // High-end desktop default
    expect(
      detectGlassTier({
        matchMediaFn: mkMatchMedia([]),
        navigatorObj: { deviceMemory: 16, hardwareConcurrency: 8, connection: { saveData: false } },
      })
    ).toBe("high");

    // prefers-reduced-transparency -> lite
    expect(
      detectGlassTier({
        matchMediaFn: mkMatchMedia(["(prefers-reduced-transparency: reduce)"]),
        navigatorObj: { deviceMemory: 16, hardwareConcurrency: 8 },
      })
    ).toBe("lite");

    // saveData -> lite
    expect(
      detectGlassTier({
        matchMediaFn: mkMatchMedia([]),
        navigatorObj: { deviceMemory: 8, hardwareConcurrency: 8, connection: { saveData: true } },
      })
    ).toBe("lite");

    // deviceMemory <= 4 AND hardwareConcurrency <= 4 -> lite
    expect(
      detectGlassTier({
        matchMediaFn: mkMatchMedia([]),
        navigatorObj: { deviceMemory: 4, hardwareConcurrency: 4 },
      })
    ).toBe("lite");

    // prefers-reduced-motion OR single low metric -> balanced
    expect(
      detectGlassTier({
        matchMediaFn: mkMatchMedia(["(prefers-reduced-motion: reduce)"]),
        navigatorObj: { deviceMemory: 16, hardwareConcurrency: 8 },
      })
    ).toBe("balanced");

    expect(
      detectGlassTier({
        matchMediaFn: mkMatchMedia([]),
        navigatorObj: { deviceMemory: 4, hardwareConcurrency: 8 },
      })
    ).toBe("balanced");

    expect(resolveEffectiveGlassTier("balanced", { navigatorObj: { deviceMemory: 16 } })).toBe("balanced");
    expect(resolveEffectiveGlassTier("lite", { navigatorObj: { deviceMemory: 16 } })).toBe("lite");
  });

  it("syncs motion tier with glass tier and prefers-reduced-motion", () => {
    const mkMatchMedia = (active = []) => (query) => ({
      matches: active.includes(query),
    });

    expect(resolveEffectiveMotionTier("high", mkMatchMedia([]))).toBe("high");
    expect(resolveEffectiveMotionTier("balanced", mkMatchMedia([]))).toBe("balanced");
    expect(resolveEffectiveMotionTier("lite", mkMatchMedia([]))).toBe("lite");
    expect(
      resolveEffectiveMotionTier("high", mkMatchMedia(["(prefers-reduced-motion: reduce)"]))
    ).toBe("lite");
    expect(
      resolveEffectiveMotionTier("balanced", mkMatchMedia(["(prefers-reduced-motion: reduce)"]))
    ).toBe("lite");
  });

  it("computes artwork luminance and adaptive AA scrim tokens", () => {
    expect(computeColorLuminance("#FFFFFF")).toBeCloseTo(1, 2);
    expect(computeColorLuminance("#000000")).toBeCloseTo(0, 2);

    const brightCover = resolveArtworkContrastTokens({ primary: "#F8FAFC", secondary: "#FDE047" }, "obsidian");
    const darkCover = resolveArtworkContrastTokens({ primary: "#0F172A", secondary: "#1E1B4B" }, "obsidian");
    expect(brightCover.scrimAlpha).toBeGreaterThan(darkCover.scrimAlpha);
    expect(brightCover.panelAlpha).toBeGreaterThan(darkCover.panelAlpha);

    const lightModeDarkCover = resolveArtworkContrastTokens({ primary: "#09090B", secondary: "#1E293B" }, "light");
    expect(lightModeDarkCover.panelAlpha).toBeGreaterThan(0.7);
  });

  it("resolves system theme and accent tokens properly", () => {
    expect(resolveEffectiveTheme("system", true)).toBe("obsidian");
    expect(resolveEffectiveTheme("system", false)).toBe("light");

    const cobaltLight = resolveAccentTokens("cobalt", "light");
    expect(cobaltLight.primary).toBe("#2563EB");

    const adaptiveBright = resolveAccentTokens("adaptive", "obsidian", "#FDE047");
    expect(adaptiveBright.primary).toBe("#FDE047");
    expect(adaptiveBright.onPrimary).toBe("#09090B");
  });
});
