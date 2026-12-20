import React from "react";
import { AnimatePresence, m } from "framer-motion";
import { useRegisterSW } from "virtual:pwa-register/react";
import { MdRefresh, MdClose } from "react-icons/md";

const ReloadPrompt = () => {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(r) {
      if (r) {
        setInterval(() => {
          r.update();
        }, 60 * 60 * 1000);
      }
    },
  });

  const close = () => {
    setNeedRefresh(false);
  };

  return (
    <AnimatePresence>
      {needRefresh && (
        <m.div
          role="alert"
          initial={{ opacity: 0, transform: "translate3d(0, 20px, 0) scale(0.96)" }}
          animate={{ opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }}
          exit={{
            opacity: 0,
            transform: "translate3d(0, 12px, 0) scale(0.96)",
            transition: { duration: 0.14, ease: [0.4, 0, 1, 1] },
          }}
          transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
          className="fixed bottom-40 md:bottom-24 left-4 z-50 p-4 rb-dock rounded-2xl flex items-center gap-3 text-ink max-w-sm"
        >
          <div className="p-2 rounded-full bg-primary/15 text-primary">
            <MdRefresh size={22} className="animate-spin" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-ink">New version available</p>
            <p className="text-xs text-ink-muted">Update now to get the latest fixes.</p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => updateServiceWorker(true)}
              className="rb-pressable px-3 py-1.5 bg-primary text-on-primary font-semibold text-xs rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
            >
              Update
            </button>
            <button
              type="button"
              onClick={close}
              aria-label="Dismiss update prompt"
              className="rb-pressable p-1 text-ink-muted hover:text-ink cursor-pointer"
            >
              <MdClose size={18} />
            </button>
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
};

export default ReloadPrompt;
