import { describe, it, expect, vi } from "vitest";
import {
  EQ_BANDS,
  EQ_PRESETS,
  MIN_EQ_DB,
  MAX_EQ_DB,
  clampEqGain,
  normalizeEqBands,
  getPresetGains,
  matchEqPreset,
} from "./equalizer";

describe("equalizer utilities", () => {
  it("defines 5 frequency bands matching ISO centers", () => {
    expect(EQ_BANDS).toHaveLength(5);
    expect(EQ_BANDS.map((b) => b.frequency)).toEqual([60, 230, 910, 3600, 14000]);
  });

  it("clamps dB gains strictly within [-12, 12] in 0.5 dB steps", () => {
    expect(clampEqGain(-20)).toBe(MIN_EQ_DB);
    expect(clampEqGain(25)).toBe(MAX_EQ_DB);
    expect(clampEqGain(3.3)).toBe(3.5);
    expect(clampEqGain("not-a-number")).toBe(0);
  });

  it("normalizes malformed band arrays safely to length 5", () => {
    expect(normalizeEqBands(null)).toEqual([0, 0, 0, 0, 0]);
    expect(normalizeEqBands([15, -18, 2])).toEqual([12, -12, 2, 0, 0]);
  });

  it("matches known presets and detects custom curves", () => {
    for (const preset of EQ_PRESETS) {
      expect(matchEqPreset(preset.gains)).toBe(preset.id);
      expect(getPresetGains(preset.id)).toEqual(preset.gains);
    }
    expect(matchEqPreset([1, 2, 3, 4, 5])).toBe("custom");
    expect(getPresetGains("unknown")).toEqual([0, 0, 0, 0, 0]);
  });

  it("gracefully no-ops in non-browser environment without AudioContext", async () => {
    const { equalizerEngine } = await import("./equalizer");
    const fakeAudio = { addEventListener: vi.fn() };
    expect(equalizerEngine.initGraph(fakeAudio)).toBe(false);
    expect(() =>
      equalizerEngine.applySettings(fakeAudio, {
        eqEnabled: true,
        eqBands: [4, 2, 0, 1, 3],
        volumeNormalization: true,
      })
    ).not.toThrow();
  });
});
