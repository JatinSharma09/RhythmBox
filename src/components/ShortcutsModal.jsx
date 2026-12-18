import React from "react";
import { AnimatePresence, m } from "framer-motion";
import { FiCommand, FiX } from "react-icons/fi";
import { usePlayerState, usePlayerDispatch } from "../context/PlayerContext";

const SHORTCUT_GROUPS = [
  {
    title: "Playback",
    items: [
      { keys: ["Space"], desc: "Play / Pause" },
      { keys: ["J", "L"], desc: "Seek backward / forward 5s" },
      { keys: ["←", "→"], desc: "Seek backward / forward 5s" },
      { keys: ["N", "P"], desc: "Next / Previous track" },
      { keys: ["Ctrl + ←", "Ctrl + →"], desc: "Previous / Next track" },
    ],
  },
  {
    title: "Volume & Display",
    items: [
      { keys: ["↑", "↓"], desc: "Volume up / down 10%" },
      { keys: ["M"], desc: "Mute / Unmute" },
      { keys: ["F"], desc: "Toggle Fullscreen player" },
      { keys: ["Ctrl + K", "/"], desc: "Open Quick Search Palette" },
      { keys: ["Esc"], desc: "Close overlay / Exit fullscreen" },
      { keys: ["?"], desc: "Toggle Keyboard Shortcuts" },
    ],
  },
];

const ShortcutsModal = () => {
  const { isShortcutsOpen } = usePlayerState();
  const { setIsShortcutsOpen } = usePlayerDispatch();

  return (
    <AnimatePresence>
      {isShortcutsOpen && (
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setIsShortcutsOpen(false)}
          className="fixed inset-0 z-[75] bg-black/68 rb-modal-backdrop flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcuts-modal-title"
        >
          <m.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-3xl rb-dock p-6 md:p-7 space-y-6 text-ink"
          >
            <div className="flex items-center justify-between border-b border-line pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-amber-500/15 text-amber-500">
                  <FiCommand size={20} />
                </div>
                <div>
                  <h2 id="shortcuts-modal-title" className="text-lg font-bold text-ink">
                    Keyboard Shortcuts
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Quick desktop hotkeys available anywhere in RhythmBox.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsShortcutsOpen(false)}
                aria-label="Close shortcuts modal"
                className="p-2 rounded-full bg-tint hover:bg-tint-hover text-ink-muted hover:text-ink transition-colors cursor-pointer"
              >
                <FiX size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {SHORTCUT_GROUPS.map((group) => (
                <div key={group.title} className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted px-1">
                    {group.title}
                  </h3>
                  <div className="space-y-2">
                    {group.items.map((item) => (
                      <div
                        key={item.desc + item.keys.join(",")}
                        className="flex items-center justify-between gap-3 p-3 rounded-2xl rb-card text-sm"
                      >
                        <span className="text-ink font-medium text-xs sm:text-sm">
                          {item.desc}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {item.keys.map((keyLabel) => (
                            <kbd
                              key={keyLabel}
                              className="px-2.5 py-1 bg-tint text-ink rounded-lg font-mono text-[11px] font-semibold border border-line shadow-sm"
                            >
                              {keyLabel}
                            </kbd>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-line text-xs text-ink-muted">
              <span>Press <kbd className="px-1.5 py-0.5 rounded bg-tint border border-line text-ink font-mono">?</kbd> anytime to toggle this panel</span>
              <span>Press <kbd className="px-1.5 py-0.5 rounded bg-tint border border-line text-ink font-mono">Esc</kbd> to dismiss</span>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
};

export default ShortcutsModal;
