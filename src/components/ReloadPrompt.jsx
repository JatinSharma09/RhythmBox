import React from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { MdRefresh, MdClose } from 'react-icons/md';

const ReloadPrompt = () => {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(r) {
      if (r) {
        // Check for app updates every 60 minutes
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
      className="fixed bottom-20 left-4 z-50 p-4 bg-surface/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl flex items-center gap-3 text-white max-w-sm"
    >
      <div className="p-2 rounded-full bg-primary/20 text-primary">
        <MdRefresh size={22} className="animate-spin" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold">New version available</p>
        <p className="text-xs text-gray-400">Update now to get the latest fixes.</p>
      </div>
      <div className="flex items-center gap-1">
        <button
          onClick={() => updateServiceWorker(true)}
          className="px-3 py-1.5 bg-primary text-black font-semibold text-xs rounded-lg hover:bg-green-400 transition-colors"
        >
          Update
        </button>
        <button
          onClick={close}
          aria-label="Dismiss update prompt"
          className="p-1 text-gray-400 hover:text-white"
        >
          <MdClose size={18} />
        </button>
      </div>
    </div>
  );
};

export default ReloadPrompt;
