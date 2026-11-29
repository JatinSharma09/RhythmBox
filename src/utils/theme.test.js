import { describe, it, expect } from "vitest";
import {
  normalizeTheme,
  normalizeSurfaceStyle,
  normalizeGlassIntensity,
  normalizeAccentColor,
  resolveEffectiveTheme,
  resolveAccentTokens,
} from "./theme";

describe("theme & customization utilities", () => {
  it("normalizes unknown theme, surface, blur, and accent values safely", () => {
    expect(normalizeTheme("amoled")).toBe("amoled");
    expect(normalizeTheme("light")).toBe("light");
    expect(normalizeTheme("invalid")).toBe("obsidian");

    expect(normalizeSurfaceStyle("liquid")).toBe("liquid");
    expect(normalizeSurfaceStyle("bad")).toBe("simple");

    expect(normalizeGlassIntensity("deep")).toBe("deep");
    expect(normalizeGlassIntensity("none")).toBe("balanced");

    expect(normalizeAccentColor("cobalt")).toBe("cobalt");
    expect(normalizeAccentColor("adaptive")).toBe("adaptive");
    expect(normalizeAccentColor("neon-pink")).toBe("emerald");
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
