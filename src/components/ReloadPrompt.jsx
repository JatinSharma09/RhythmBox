import React from "react";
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

  if (!needRefresh) return null;

  return (
    <div
      role="alert"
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
          onClick={() => updateServiceWorker(true)}
          className="px-3 py-1.5 bg-primary text-on-primary font-semibold text-xs rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
        >
          Update
        </button>
        <button
          onClick={close}
          aria-label="Dismiss update prompt"
          className="p-1 text-ink-muted hover:text-ink cursor-pointer"
        >
          <MdClose size={18} />
        </button>
      </div>
    </div>
  );
};

export default ReloadPrompt;
