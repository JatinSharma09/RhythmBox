/**
 * RhythmBox Web Audio Equalizer & Volume Normalization Service
 * Uses a lazy AudioContext + 5 BiquadFilterNode bands + DynamicsCompressorNode.
 * Leaves native <audio> untouched until EQ or Volume Normalization is enabled.
 */

export const EQ_BANDS = [
  { frequency: 60, label: "60 Hz", shortLabel: "60", type: "lowshelf" },
  { frequency: 230, label: "230 Hz", shortLabel: "230", type: "peaking" },
  { frequency: 910, label: "910 Hz", shortLabel: "910", type: "peaking" },
  { frequency: 3600, label: "3.6 kHz", shortLabel: "3.6k", type: "peaking" },
  { frequency: 14000, label: "14 kHz", shortLabel: "14k", type: "highshelf" },
];

export const MIN_EQ_DB = -12;
export const MAX_EQ_DB = 12;

export const EQ_PRESETS = [
  { id: "flat", label: "Flat", gains: [0, 0, 0, 0, 0] },
  { id: "bass-boost", label: "Bass Boost", gains: [6, 4.5, 0, -1, 1] },
  { id: "vocal", label: "Vocal Clarity", gains: [-3, -1.5, 4, 4.5, 1.5] },
  { id: "pop", label: "Pop", gains: [-1.5, 2, 4, 2, -1] },
  { id: "rock", label: "Rock", gains: [4.5, 2.5, -1.5, 3, 4] },
  { id: "electronic", label: "Electronic", gains: [5, 3.5, 0.5, 2.5, 5] },
  { id: "treble", label: "Treble Boost", gains: [-1, 0, 1, 4, 6] },
];

export function clampEqGain(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(MIN_EQ_DB, Math.min(MAX_EQ_DB, Math.round(num * 2) / 2));
}

export function normalizeEqBands(bands) {
  return EQ_BANDS.map((_, idx) =>
    Array.isArray(bands) ? clampEqGain(bands[idx]) : 0
  );
}

export function getPresetGains(presetId) {
  const found = EQ_PRESETS.find((p) => p.id === presetId);
  return found ? [...found.gains] : [...EQ_PRESETS[0].gains];
}

export function matchEqPreset(bands) {
  const normalized = normalizeEqBands(bands);
  const found = EQ_PRESETS.find((preset) =>
    preset.gains.every((g, i) => Math.abs(g - normalized[i]) < 0.01)
  );
  return found ? found.id : "custom";
}

class EqualizerEngine {
  constructor() {
    this.ctx = null;
    this.source = null;
    this.filters = [];
    this.compressor = null;
    this.attachedElement = null;
    this.isSupported =
      typeof window !== "undefined" &&
      Boolean(window.AudioContext || window.webkitAudioContext);
    this.disabledDueToError = false;
  }

  /**
   * Initialize the Web Audio processing graph once for the single <audio> element.
   * Safe to call repeatedly; no-ops if already initialized or unsupported.
   */
  initGraph(audioElement) {
    if (this.disabledDueToError || !this.isSupported || !audioElement) {
      return false;
    }
    if (this.ctx && this.attachedElement === audioElement) {
      return true;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx || typeof audioElement.addEventListener !== "function") {
      return false;
    }

    try {
      this.ctx = new AudioCtx();
      this.source = this.ctx.createMediaElementSource(audioElement);

      this.filters = EQ_BANDS.map((band) => {
        const filter = this.ctx.createBiquadFilter();
        filter.type = band.type;
        filter.frequency.value = band.frequency;
        filter.Q.value = band.type === "peaking" ? 1.0 : 0.7;
        filter.gain.value = 0;
        return filter;
      });

      this.compressor = this.ctx.createDynamicsCompressor();
      this._setCompressorBypass(true);

      // Connect: source -> filter[0] -> ... -> filter[n-1] -> compressor -> destination
      let prevNode = this.source;
      for (const filter of this.filters) {
        prevNode.connect(filter);
        prevNode = filter;
      }
      prevNode.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.attachedElement = audioElement;
      return true;
    } catch (err) {
      console.warn("[EqualizerEngine] Web Audio graph init bypassed:", err);
      this.disabledDueToError = true;
      this.ctx = null;
      this.source = null;
      this.filters = [];
      this.compressor = null;
      return false;
    }
  }

  _setCompressorBypass(bypass) {
    if (!this.compressor || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (bypass) {
      this.compressor.threshold.setTargetAtTime(0, now, 0.02);
      this.compressor.knee.setTargetAtTime(0, now, 0.02);
      this.compressor.ratio.setTargetAtTime(1, now, 0.02);
    } else {
      this.compressor.threshold.setTargetAtTime(-18, now, 0.02);
      this.compressor.knee.setTargetAtTime(12, now, 0.02);
      this.compressor.ratio.setTargetAtTime(4, now, 0.02);
      this.compressor.attack.setTargetAtTime(0.003, now, 0.02);
      this.compressor.release.setTargetAtTime(0.25, now, 0.02);
    }
  }

  async resumeContext() {
    if (this.ctx && this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        // Ignore resume failure prior to user gesture
      }
    }
  }

  /**
   * Apply Equalizer gains and Volume Normalization state to the Web Audio graph.
   * Lazily builds the graph only when at least one DSP feature is turned ON.
   */
  applySettings(audioElement, { eqEnabled = false, eqBands = [], volumeNormalization = false } = {}) {
    const needsDsp = Boolean(eqEnabled || volumeNormalization);
    if (!this.ctx && !needsDsp) {
      return;
    }

    if (!this.ctx && needsDsp) {
      const initialized = this.initGraph(audioElement);
      if (!initialized) return;
    }

    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const normalized = normalizeEqBands(eqBands);
    this.filters.forEach((filter, idx) => {
      const targetGain = eqEnabled ? normalized[idx] : 0;
      filter.gain.setTargetAtTime(targetGain, now, 0.015);
    });

    this._setCompressorBypass(!volumeNormalization);
  }
}

export const equalizerEngine = new EqualizerEngine();
export default equalizerEngine;
