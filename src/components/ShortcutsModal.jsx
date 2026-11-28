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
          className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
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
            className="w-full max-w-2xl rounded-3xl bg-[#121216]/95 border border-white/10 p-6 md:p-7 shadow-2xl space-y-6"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-amber-500/15 text-amber-400">
                  <FiCommand size={20} />
                </div>
                <div>
                  <h2 id="shortcuts-modal-title" className="text-lg font-bold text-white">
                    Keyboard Shortcuts
                  </h2>
                  <p className="text-xs text-gray-400">
                    Quick desktop hotkeys available anywhere in RhythmBox.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsShortcutsOpen(false)}
                aria-label="Close shortcuts modal"
                className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white transition-colors cursor-pointer"
              >
                <FiX size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {SHORTCUT_GROUPS.map((group) => (
                <div key={group.title} className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 px-1">
                    {group.title}
                  </h3>
                  <div className="space-y-2">
                    {group.items.map((item) => (
                      <div
                        key={item.desc + item.keys.join(",")}
                        className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/[0.03] border border-white/5 text-sm"
                      >
                        <span className="text-gray-200 font-medium text-xs sm:text-sm">
                          {item.desc}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {item.keys.map((keyLabel) => (
                            <kbd
                              key={keyLabel}
                              className="px-2.5 py-1 bg-white/10 text-white rounded-lg font-mono text-[11px] font-semibold border border-white/10 shadow-sm"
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

            <div className="flex items-center justify-between pt-2 border-t border-white/5 text-xs text-gray-400">
              <span>Press <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white font-mono">?</kbd> anytime to toggle this panel</span>
              <span>Press <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white font-mono">Esc</kbd> to dismiss</span>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
};

export default ShortcutsModal;
