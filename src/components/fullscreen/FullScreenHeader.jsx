import React, { useState, useEffect } from 'react';
import {
  MdKeyboardArrowDown,
  MdMoreVert,
  MdGradient,
  MdExpandMore,
  MdCheck,
  MdEqualizer,
  MdOfflinePin,
  MdDownloadForOffline,
  MdPerson,
  MdBookmarkBorder,
} from 'react-icons/md';
import { BG_VISUALIZER_OPTIONS, settingsManager } from '../../services/settingsManager';
import AudioOutputPicker from '../AudioOutputPicker';

const FullScreenHeader = ({
  albumName,
  bgVisualizer,
  currentDownloadState,
  queueLength,
  actionsMenuOpen,
  setActionsMenuOpen,
  onClose,
  onOpenEq,
  onToggleDownload,
  onGoToArtist,
  onSaveQueue,
  onPointerMove,
  addToast,
}) => {
  const [bgMenuOpen, setBgMenuOpen] = useState(false);
  const [outputMenuOpen, setOutputMenuOpen] = useState(false);

  const closeActionsMenu = () => {
    setActionsMenuOpen(false);
    setBgMenuOpen(false);
    setOutputMenuOpen(false);
  };

  useEffect(() => {
    if (!actionsMenuOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setActionsMenuOpen(false);
        setBgMenuOpen(false);
        setOutputMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [actionsMenuOpen, setActionsMenuOpen]);

  const activeBgOption =
    BG_VISUALIZER_OPTIONS.find((opt) => opt.id === bgVisualizer) || BG_VISUALIZER_OPTIONS[0];

  return (
    <div
      data-fs-drag-handle="true"
      className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-8 bg-gradient-to-b from-black/55 via-black/20 to-transparent md:static md:px-8 md:py-3.5 md:bg-none flex-shrink-0 touch-none"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Minimize full screen player"
        onPointerMove={onPointerMove}
        className="rb-fs-pill rb-glass-pill rb-pointer-glass rb-pill-refract w-11 h-11 rounded-full flex items-center justify-center text-white cursor-pointer flex-shrink-0"
      >
        <MdKeyboardArrowDown size={25} />
      </button>

      <div className="flex flex-col items-center min-w-0 px-3 text-center drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
        <span className="text-[11px] font-bold tracking-[0.14em] uppercase text-white/95">
          Now Playing
        </span>
        <span className="text-xs text-white/75 truncate max-w-[190px] sm:max-w-[280px] mt-0.5">
          {albumName || 'RhythmBox'}
        </span>
      </div>

      <div className="relative flex-shrink-0">
        <button
          type="button"
          onClick={() => {
            setActionsMenuOpen((prev) => {
              const next = !prev;
              if (!next) {
                setBgMenuOpen(false);
                setOutputMenuOpen(false);
              }
              return next;
            });
          }}
          aria-label="Player options menu"
          aria-expanded={actionsMenuOpen}
          onPointerMove={onPointerMove}
          className="rb-fs-pill rb-glass-pill rb-pointer-glass rb-pill-refract w-11 h-11 rounded-full flex items-center justify-center text-white cursor-pointer"
        >
          <MdMoreVert size={22} />
        </button>

        {actionsMenuOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={closeActionsMenu} />
            <div className="absolute right-0 mt-2 w-[min(18rem,calc(100vw-2rem))] max-h-[min(72dvh,520px)] overflow-y-auto rounded-2xl rb-dock bg-[#16161C]/95 border border-white/15 shadow-2xl p-1.5 z-50 text-sm">
              {/* Background Style Dropdown */}
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setBgMenuOpen((prev) => !prev);
                    setOutputMenuOpen(false);
                  }}
                  aria-expanded={bgMenuOpen}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-white/90 hover:bg-white/10 transition-colors text-left cursor-pointer min-h-[40px]"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <MdGradient size={18} className="text-primary flex-shrink-0" />
                    <span className="truncate">Background Style</span>
                  </span>
                  <span className="flex items-center gap-1 text-[11px] text-white/55 flex-shrink-0 max-w-[108px]">
                    <span className="truncate">{activeBgOption?.shortLabel}</span>
                    <MdExpandMore
                      size={18}
                      className={`flex-shrink-0 transition-transform duration-200 ${
                        bgMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                {bgMenuOpen && (
                  <div className="mt-1 mb-1.5 mx-1 p-1.5 rounded-xl bg-white/[0.06] border border-white/10 space-y-0.5">
                    {BG_VISUALIZER_OPTIONS.map((opt) => {
                      const isSelected = bgVisualizer === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            settingsManager.setSetting('bgVisualizer', opt.id);
                            addToast(`${opt.shortLabel} active`, 'info');
                            setBgMenuOpen(false);
                          }}
                          aria-pressed={isSelected}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer min-h-[34px] ${
                            isSelected
                              ? 'bg-primary/20 text-primary font-semibold'
                              : 'text-white/90 hover:bg-white/10'
                          }`}
                        >
                          <span className="min-w-0">
                            <span className="block truncate">{opt.shortLabel}</span>
                            <span
                              className={`block text-[10px] truncate ${
                                isSelected ? 'text-primary/80' : 'text-white/50'
                              }`}
                            >
                              {opt.badge}
                            </span>
                          </span>
                          {isSelected && <MdCheck size={15} className="flex-shrink-0 text-primary" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Audio Output Picker Dropdown (hidden when unsupported) */}
              <AudioOutputPicker
                variant="menu"
                darkOverlay
                expanded={outputMenuOpen}
                onToggle={() => {
                  setOutputMenuOpen((prev) => !prev);
                  setBgMenuOpen(false);
                }}
                onSelect={closeActionsMenu}
              />

              <div className="my-1 border-t border-white/10" />

              <button
                type="button"
                onClick={() => {
                  closeActionsMenu();
                  onOpenEq();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-white/90 hover:bg-white/10 transition-colors text-left cursor-pointer min-h-[40px]"
              >
                <MdEqualizer size={18} className="text-primary" />
                <span>Sound Equalizer</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  closeActionsMenu();
                  onToggleDownload();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-white/90 hover:bg-white/10 transition-colors text-left cursor-pointer min-h-[40px]"
              >
                {currentDownloadState.status === 'downloaded' ? (
                  <MdOfflinePin size={18} className="text-primary" />
                ) : (
                  <MdDownloadForOffline size={18} className="text-white/75" />
                )}
                <span>
                  {currentDownloadState.status === 'downloaded'
                    ? 'Downloaded Offline'
                    : currentDownloadState.status === 'downloading'
                    ? `Downloading (${currentDownloadState.progress}%)`
                    : 'Download Offline'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  closeActionsMenu();
                  onGoToArtist();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-white/90 hover:bg-white/10 transition-colors text-left cursor-pointer min-h-[40px]"
              >
                <MdPerson size={18} className="text-white/75" />
                <span>Go to Artist</span>
              </button>

              {queueLength > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    closeActionsMenu();
                    onSaveQueue();
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-white/90 hover:bg-white/10 transition-colors text-left cursor-pointer min-h-[40px]"
                >
                  <MdBookmarkBorder size={18} className="text-white/75" />
                  <span>Save Queue as Playlist</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default React.memo(FullScreenHeader);
