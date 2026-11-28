import React, { useState, useEffect } from "react";
import { FiSliders, FiRotateCcw } from "react-icons/fi";
import {
  EQ_BANDS,
  EQ_PRESETS,
  MIN_EQ_DB,
  MAX_EQ_DB,
  normalizeEqBands,
} from "../services/equalizer";
import { settingsManager } from "../services/settingsManager";

const formatDb = (val) => {
  const rounded = Math.round(val * 10) / 10;
  if (rounded > 0) return `+${rounded}`;
  return `${rounded}`;
};

const EqualizerPanel = ({ compact = false, showHeader = true }) => {
  const [settings, setSettings] = useState(() => settingsManager.getSettings());

  useEffect(() => {
    return settingsManager.subscribe(setSettings);
  }, []);

  const bands = normalizeEqBands(settings.eqBands);
  const activePreset = settings.eqPreset || "flat";
  const isEnabled = Boolean(settings.eqEnabled);

  const handleToggleEnabled = () => {
    settingsManager.setSetting("eqEnabled", !isEnabled);
  };

  const handleSelectPreset = (presetId) => {
    if (!isEnabled) {
      settingsManager.setSetting("eqEnabled", true);
    }
    settingsManager.setSetting("eqPreset", presetId);
  };

  const handleBandChange = (bandIndex, nextValue) => {
    if (!isEnabled) {
      settingsManager.setSetting("eqEnabled", true);
    }
    const updated = [...bands];
    updated[bandIndex] = parseFloat(nextValue);
    settingsManager.setSetting("eqBands", updated);
  };

  const handleReset = () => {
    settingsManager.setSetting("eqPreset", "flat");
  };

  const activePresetLabel =
    activePreset === "custom"
      ? "Custom"
      : EQ_PRESETS.find((p) => p.id === activePreset)?.label || "Flat";

  return (
    <div
      className={`rounded-2xl border border-white/10 bg-white/[0.02] ${
        compact ? "p-4 space-y-4" : "p-4 md:p-5 space-y-5"
      }`}
    >
      {showHeader && (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white flex items-center gap-2">
              <FiSliders size={16} className="text-primary shrink-0" />
              <span>5-Band Graphic Equalizer</span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  isEnabled
                    ? "bg-primary/15 text-primary border-primary/30"
                    : "bg-white/5 text-gray-400 border-white/10"
                }`}
              >
                {isEnabled ? activePresetLabel : "Off"}
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              Real-time frequency shaping across 60 Hz – 14 kHz (-12 to +12 dB).
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset equalizer to flat"
              title="Reset to Flat"
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white border border-white/5 transition-colors cursor-pointer"
            >
              <FiRotateCcw size={14} />
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={isEnabled}
              aria-label="Toggle equalizer"
              onClick={handleToggleEnabled}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                isEnabled ? "bg-primary" : "bg-white/10"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                  isEnabled ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>
      )}

      {/* Preset Selector Pills */}
      <div className="flex flex-wrap gap-1.5">
        {EQ_PRESETS.map((preset) => {
          const isSelected = activePreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleSelectPreset(preset.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                isSelected
                  ? "bg-primary text-black border-primary shadow-md shadow-primary/20"
                  : "bg-white/[0.04] hover:bg-white/[0.08] text-gray-300 hover:text-white border-white/10"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
        {activePreset === "custom" && (
          <span className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-400/30">
            Custom
          </span>
        )}
      </div>

      {/* 5-Band Vertical Faders */}
      <div
        className={`relative grid grid-cols-5 gap-2 sm:gap-4 pt-2 pb-1 px-1 transition-opacity ${
          isEnabled ? "opacity-100" : "opacity-55"
        }`}
      >
        {EQ_BANDS.map((band, idx) => {
          const gain = bands[idx];
          // Map [-12, +12] -> [0%, 100%]
          const percent = ((gain - MIN_EQ_DB) / (MAX_EQ_DB - MIN_EQ_DB)) * 100;
          const isBoost = gain >= 0;
          const fillBottom = isBoost ? 50 : percent;
          const fillHeight = Math.abs(percent - 50);

          return (
            <div key={band.frequency} className="flex flex-col items-center gap-2">
              <span
                className={`text-[11px] font-mono font-semibold tabular-nums ${
                  gain === 0
                    ? "text-gray-400"
                    : isBoost
                    ? "text-primary"
                    : "text-cyan-400"
                }`}
              >
                {formatDb(gain)} dB
              </span>

              {/* Vertical Visual Track + Accessible Input */}
              <div
                className={`relative w-10 sm:w-12 flex items-center justify-center ${
                  compact ? "h-28" : "h-36"
                }`}
              >
                {/* Background Rail */}
                <div className="w-1.5 h-full rounded-full bg-white/10 relative overflow-hidden">
                  {/* Center 0 dB Tick */}
                  <div className="absolute left-0 right-0 top-1/2 h-px bg-white/25 -translate-y-1/2" />
                  {/* Active Fill Bar from 0 dB center */}
                  <div
                    className={`absolute left-0 right-0 rounded-full transition-all duration-75 ${
                      isBoost ? "bg-primary" : "bg-cyan-400"
                    }`}
                    style={{
                      bottom: `${fillBottom}%`,
                      height: `${fillHeight}%`,
                    }}
                  />
                </div>

                {/* Thumb Indicator */}
                <div
                  className="pointer-events-none absolute left-1/2 -translate-x-1/2 translate-y-1/2 w-4 h-4 rounded-full bg-white shadow-[0_0_10px_rgba(34,197,94,0.45)] border-2 border-primary transition-all duration-75"
                  style={{ bottom: `${percent}%` }}
                />

                {/* Rotated Accessible Range Input */}
                <input
                  type="range"
                  min={MIN_EQ_DB}
                  max={MAX_EQ_DB}
                  step={0.5}
                  value={gain}
                  aria-label={`${band.label} equalizer gain`}
                  onChange={(e) => handleBandChange(idx, e.target.value)}
                  className={`absolute cursor-pointer opacity-0 ${
                    compact ? "w-28 h-10" : "w-36 h-12"
                  }`}
                  style={{ transform: "rotate(-90deg)" }}
                />
              </div>

              <span className="text-[11px] font-medium text-gray-300 tracking-tight">
                <span className="hidden sm:inline">{band.label}</span>
                <span className="sm:hidden">{band.shortLabel}</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default EqualizerPanel;
