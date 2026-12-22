import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { LazyMotion, domAnimation, m, AnimatePresence } from 'framer-motion';
import {
  MdOutlineLyrics,
  MdDeleteSweep,
  MdEqualizer,
  MdClose,
  MdKeyboardArrowDown,
  MdSkipNext,
} from 'react-icons/md';
import { FaPlay, FaPause } from 'react-icons/fa6';
import { usePlayerState, usePlayerDispatch } from '../context/PlayerContext';
import { useToast } from '../context/ToastContext';
import api from '../services/apiClient';
import offlineDownloads from '../services/offlineDownloads';
import { settingsManager } from '../services/settingsManager';
import { createPointerSheenHandler } from '../utils/pointerSheen';
import { rubberBand, EASE_OUT_BEZIER, EASE_DRAWER_BEZIER, EASE_EXIT_BEZIER } from '../utils/motion';
import AppleMusicBackground from './AppleMusicBackground';
import EqualizerPanel from './EqualizerPanel';
import LyricsPanel from './LyricsPanel';
import SafeImage from './SafeImage';
import FullScreenHeader from './fullscreen/FullScreenHeader';
import FullScreenArtworkStage from './fullscreen/FullScreenArtworkStage';
import FullScreenQueuePanel from './fullscreen/FullScreenQueuePanel';
import FullScreenMobileLyricsView from './fullscreen/FullScreenMobileLyricsView';

const FullScreenPlayer = ({ isVisible, onClose }) => {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const {
    queue,
    isPlaying,
    isCommandOpen,
    isShortcutsOpen,
    currentSong,
    currentSongIndex,
    shuffle,
    repeat,
    favorites,
    history,
  } = usePlayerState();

  const {
    togglePlayPause,
    playSong,
    cleanTitle,
    playNextSong,
    playPreviousSong,
    toggleShuffle,
    toggleRepeat,
    reorderQueue,
    removeFromQueue,
    clearQueue,
    toggleFavorite,
    createPlaylist,
  } = usePlayerDispatch();

  const [downloadSnapshot, setDownloadSnapshot] = useState(() => offlineDownloads.getSnapshot());
  const [activeTab, setActiveTab] = useState('queue'); // desktop: "queue" | "lyrics"
  const [isTheaterMode, setIsTheaterMode] = useState(false); // desktop focus mode
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileSheetTab, setMobileSheetTab] = useState('queue'); // mobile: "queue" | "lyrics"
  const [eqOpen, setEqOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [isGestureDragging, setIsGestureDragging] = useState(false);
  const [isLyricsScrolling, setIsLyricsScrolling] = useState(false);
  const [bgVisualizer, setBgVisualizer] = useState(() => settingsManager.getSettings().bgVisualizer);

  const swipeStartRef = useRef(null);
  const dragLayerRef = useRef(null);
  const handlePointerMove = useMemo(() => createPointerSheenHandler(), []);

  useEffect(() => offlineDownloads.subscribe(setDownloadSnapshot), []);
  useEffect(() => settingsManager.subscribe((s) => setBgVisualizer(s.bgVisualizer)), []);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const isFav = favorites?.some((f) => f.id === currentSong?.id);
  const currentDownloadState = currentSong?.id
    ? (() => {
        const isDone = downloadSnapshot.downloads?.some(
          (d) => String(d.id) === String(currentSong.id)
        );
        const activeEntry = downloadSnapshot.active?.find(
          (a) => String(a.id) === String(currentSong.id)
        );
        if (activeEntry) return { status: 'downloading', progress: activeEntry.progress };
        if (isDone) return { status: 'downloaded', progress: 100 };
        return { status: 'idle', progress: 0 };
      })()
    : { status: 'idle', progress: 0 };

  const handleHeaderTouchStart = (e) => {
    if (e.touches.length !== 1 || mobileSheetOpen || eqOpen || actionsMenuOpen) return;
    swipeStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      t: performance.now(),
      axis: null,
    };
  };

  const handleHeaderTouchMove = (e) => {
    const start = swipeStartRef.current;
    if (!start || e.touches.length !== 1 || mobileSheetOpen || eqOpen || actionsMenuOpen) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;

    if (!start.axis) {
      if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
      start.axis = dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.15 ? 'y' : 'cancel';
      if (start.axis === 'y') setIsGestureDragging(true);
    }

    if (start.axis === 'y' && dragLayerRef.current) {
      const offset = dy >= 0 ? dy : rubberBand(dy * 0.2, 24);
      dragLayerRef.current.style.transition = 'none';
      dragLayerRef.current.style.transform = `translate3d(0, ${offset}px, 0)`;
      dragLayerRef.current.style.opacity = dy >= 0 ? String(Math.max(0.55, 1 - dy / 420)) : '1';
    }
  };

  const resetSheetDrag = () => {
    if (dragLayerRef.current) {
      dragLayerRef.current.style.transition =
        'transform var(--dur-base) var(--ease-drawer), opacity var(--dur-fast) ease';
      dragLayerRef.current.style.transform = 'translate3d(0, 0, 0)';
      dragLayerRef.current.style.opacity = '1';
    }
    setIsGestureDragging(false);
  };

  const handleHeaderTouchEnd = (e) => {
    const start = swipeStartRef.current;
    if (!start || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    const elapsed = Math.max(1, performance.now() - start.t);
    const vy = dy / elapsed;
    swipeStartRef.current = null;

    if (
      start.axis === 'y' &&
      (dy > 105 || (vy > 0.15 && dy > 36)) &&
      Math.abs(dy) > Math.abs(dx) * 1.2 &&
      !mobileSheetOpen &&
      !eqOpen &&
      !actionsMenuOpen
    ) {
      setIsGestureDragging(false);
      onClose();
    } else {
      resetSheetDrag();
    }
  };

  const handleToggleDownload = useCallback(async () => {
    if (!currentSong?.id || !currentSong?.url) return;
    if (currentDownloadState.status === 'downloaded') {
      await offlineDownloads.removeDownload(currentSong.id);
      addToast('Removed from offline downloads', 'info');
    } else if (currentDownloadState.status === 'downloading') {
      offlineDownloads.cancelDownload(currentSong.id);
      addToast('Download cancelled', 'info');
    } else {
      try {
        addToast(`Downloading "${cleanTitle(currentSong.title)}"...`, 'info');
        await offlineDownloads.downloadTrack(currentSong);
        addToast('Saved for offline playback', 'success');
      } catch (err) {
        addToast(`Download failed: ${err.message}`, 'error');
      }
    }
  }, [currentSong, currentDownloadState.status, addToast, cleanTitle]);

  const handleGoToArtist = useCallback(async () => {
    if (!currentSong?.artist || currentSong.artist === 'RhythmBox' || currentSong.artist === 'Unknown Artist') return;
    if (currentSong.artistId) {
      onClose?.();
      navigate(`/artist/${currentSong.artistId}`);
      return;
    }
    try {
      const resolved = await api.resolveArtistByName(currentSong.artist);
      if (resolved?.id) {
        onClose?.();
        navigate(`/artist/${resolved.id}`, { state: { artist: resolved } });
      } else {
        addToast('Artist page not available for this track', 'info');
      }
    } catch {
      addToast('Could not load artist details', 'error');
    }
  }, [currentSong, onClose, navigate, addToast]);

  const handleSaveQueue = useCallback(() => {
    if (!queue || queue.length === 0) return;
    const label = `Queue Mix ${new Date().toLocaleDateString()}`;
    createPlaylist(label, queue);
  }, [queue, createPlaylist]);

  const handleOpenSheetOrTab = useCallback((tab) => {
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      setActiveTab(tab);
      if (tab !== 'lyrics') setIsTheaterMode(false);
    } else {
      setMobileSheetTab(tab);
      setMobileSheetOpen(true);
    }
  }, []);

  const isBgPausedOverlayOpen =
    eqOpen || isCommandOpen || isShortcutsOpen || isGestureDragging || isLyricsScrolling || actionsMenuOpen;

  return (
    <LazyMotion features={domAnimation}>
      <AnimatePresence>
        {isVisible && (
          <m.div
            ref={dragLayerRef}
            data-theme="obsidian"
            initial={{ opacity: 0, transform: 'translate3d(0, 100%, 0)' }}
            animate={{ opacity: 1, transform: 'translate3d(0, 0, 0)' }}
            exit={{
              opacity: 0,
              transform: 'translate3d(0, 100%, 0)',
              transition: { duration: prefersReducedMotion ? 0.08 : 0.22, ease: EASE_EXIT_BEZIER },
            }}
            transition={{ duration: prefersReducedMotion ? 0.08 : 0.34, ease: EASE_DRAWER_BEZIER }}
            onTouchStart={handleHeaderTouchStart}
            onTouchMove={handleHeaderTouchMove}
            onTouchEnd={handleHeaderTouchEnd}
            onTouchCancel={resetSheetDrag}
            className={`fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#09090B] text-white h-[100dvh] ${
              isGestureDragging ? 'rb-will-change' : ''
            }`}
          >
            {isVisible && (
              <AppleMusicBackground
                currentSong={currentSong}
                isPlaying={isPlaying}
                isOverlayOpen={isBgPausedOverlayOpen}
                mode={prefersReducedMotion ? 'static-ambient' : bgVisualizer}
              />
            )}

            <div className="relative z-10 h-full flex flex-col justify-between">
              {/* Top Header (hidden on mobile when full-bleed lyrics mode takes over with its single sticky header) */}
              <div className={mobileSheetOpen && mobileSheetTab === 'lyrics' ? 'hidden md:block' : ''}>
                <FullScreenHeader
                  albumName={cleanTitle(currentSong?.album)}
                  bgVisualizer={bgVisualizer}
                  currentDownloadState={currentDownloadState}
                  queueLength={queue.length}
                  actionsMenuOpen={actionsMenuOpen}
                  setActionsMenuOpen={setActionsMenuOpen}
                  onClose={onClose}
                  onOpenEq={() => setEqOpen(true)}
                  onToggleDownload={handleToggleDownload}
                  onGoToArtist={handleGoToArtist}
                  onSaveQueue={handleSaveQueue}
                  onPointerMove={handlePointerMove}
                  addToast={addToast}
                />
              </div>

              {/* Equalizer Modal */}
              <AnimatePresence>
                {eqOpen && (
                  <m.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setEqOpen(false)}
                    className="fixed inset-0 z-[60] bg-black/60 rb-modal-backdrop flex items-center justify-center p-4"
                  >
                    <m.div
                      initial={{ opacity: 0, transform: 'translate3d(0, 12px, 0) scale(0.96)' }}
                      animate={{ opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }}
                      exit={{
                        opacity: 0,
                        transform: 'translate3d(0, 8px, 0) scale(0.96)',
                        transition: { duration: 0.14, ease: EASE_EXIT_BEZIER },
                      }}
                      transition={{ duration: 0.2, ease: EASE_OUT_BEZIER }}
                      onClick={(e) => e.stopPropagation()}
                      className="w-full max-w-lg rounded-3xl bg-[#121216]/95 border border-white/15 p-4 sm:p-5 shadow-2xl space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-white flex items-center gap-2">
                          <MdEqualizer size={18} className="text-primary" />
                          Sound Equalizer
                        </span>
                        <button
                          type="button"
                          onClick={() => setEqOpen(false)}
                          aria-label="Close Equalizer"
                          className="min-w-[24px] min-h-[24px] p-1.5 rounded-full bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white transition-colors cursor-pointer"
                        >
                          <MdClose size={18} />
                        </button>
                      </div>
                      <EqualizerPanel compact />
                    </m.div>
                  </m.div>
                )}
              </AnimatePresence>

              {/* Main Content Area */}
              <div
                className={`flex-1 flex flex-col md:flex-row overflow-hidden min-h-0 ${
                  mobileSheetOpen && mobileSheetTab === 'lyrics' ? 'hidden md:flex' : ''
                }`}
              >
                {/* Left Artwork Column (collapses smoothly when desktop Theater / Focus Mode is active) */}
                {!(isTheaterMode && activeTab === 'lyrics') && (
                  <FullScreenArtworkStage
                    currentSong={currentSong}
                    cleanTitle={cleanTitle}
                    isPlaying={isPlaying}
                    isFav={isFav}
                    shuffle={shuffle}
                    repeat={repeat}
                    isMobileLyricsActive={mobileSheetOpen && mobileSheetTab === 'lyrics'}
                    isDesktopLyricsActive={activeTab === 'lyrics'}
                    onToggleFavorite={toggleFavorite}
                    onTogglePlayPause={togglePlayPause}
                    onPrevious={playPreviousSong}
                    onNext={playNextSong}
                    onToggleShuffle={toggleShuffle}
                    onToggleRepeat={toggleRepeat}
                    onGoToArtist={handleGoToArtist}
                    onOpenEq={() => setEqOpen(true)}
                    onOpenSheetOrTab={handleOpenSheetOrTab}
                    onPointerMove={handlePointerMove}
                  />
                )}

                {/* Desktop Right Column (adaptive 40/60 split in Lyrics tab, full width in Theater Mode) */}
                <div
                  className={`hidden md:flex flex-1 flex-col px-6 md:px-8 py-4 min-h-0 overflow-hidden ${
                    isTheaterMode && activeTab === 'lyrics'
                      ? 'md:w-full max-w-4xl mx-auto'
                      : activeTab === 'lyrics'
                      ? 'md:w-[58%] lg:w-[60%]'
                      : 'md:w-[52%]'
                  }`}
                >
                  {/* Slim Floating Mini-Bar when Desktop Focus / Theater Mode is enabled */}
                  {isTheaterMode && activeTab === 'lyrics' && (
                    <div className="mb-3 px-3.5 py-2 rounded-2xl bg-white/[0.08] border border-white/15 flex items-center justify-between gap-3 flex-shrink-0">
                      <div className="flex items-center gap-3 min-w-0">
                        <SafeImage
                          src={currentSong?.image}
                          alt={cleanTitle(currentSong?.title) || 'Track art'}
                          width="36"
                          height="36"
                          iconSize={14}
                          className="w-9 h-9 rounded-lg object-cover flex-shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">
                            {cleanTitle(currentSong?.title) || 'No song playing'}
                          </p>
                          <p className="text-[11px] text-white/65 truncate">
                            {currentSong?.artist || 'RhythmBox'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <button
                          type="button"
                          onClick={togglePlayPause}
                          aria-label={isPlaying ? 'Pause' : 'Play'}
                          className="rb-fs-pill rb-glass-pill w-9 h-9 rounded-full flex items-center justify-center text-white cursor-pointer"
                        >
                          {isPlaying ? <FaPause size={13} /> : <FaPlay size={12} className="ml-0.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={playNextSong}
                          aria-label="Next song"
                          className="rb-fs-pill rb-glass-pill w-9 h-9 rounded-full flex items-center justify-center text-white cursor-pointer"
                        >
                          <MdSkipNext size={20} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Desktop Segmented Tab Switcher */}
                  <div className="pb-3 flex items-center justify-between border-b border-white/10 flex-shrink-0">
                    <div
                      onPointerMove={handlePointerMove}
                      className="rb-fs-pill rb-glass-pill rb-pointer-glass rb-pill-refract flex items-center gap-1.5 p-1 rounded-2xl"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('queue');
                          setIsTheaterMode(false);
                        }}
                        className={`min-h-[32px] px-4 py-1.5 rounded-xl text-sm font-semibold transition-colors duration-200 cursor-pointer ${
                          activeTab === 'queue'
                            ? 'bg-white text-black shadow-md'
                            : 'text-gray-300 hover:text-white'
                        }`}
                      >
                        Up Next ({queue.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('lyrics')}
                        className={`min-h-[32px] px-4 py-1.5 rounded-xl text-sm font-semibold transition-colors duration-200 flex items-center gap-1.5 cursor-pointer ${
                          activeTab === 'lyrics'
                            ? 'bg-white text-black shadow-md'
                            : 'text-gray-300 hover:text-white'
                        }`}
                      >
                        <MdOutlineLyrics size={16} />
                        Lyrics
                      </button>
                    </div>

                    {activeTab === 'queue' && queue.length > 0 && (
                      <button
                        type="button"
                        onClick={clearQueue}
                        aria-label="Clear queue"
                        onPointerMove={handlePointerMove}
                        className="rb-fs-pill rb-glass-pill rb-pointer-glass min-h-[32px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-gray-200 hover:text-red-300 transition-colors cursor-pointer"
                      >
                        <MdDeleteSweep size={16} />
                        Clear
                      </button>
                    )}
                  </div>

                  {activeTab === 'lyrics' ? (
                    <div className="flex-1 overflow-hidden flex flex-col min-h-0 relative pt-2">
                      <LyricsPanel
                        currentSong={currentSong}
                        isCompact={false}
                        isActiveView={isVisible && activeTab === 'lyrics'}
                        isTheaterMode={isTheaterMode}
                        onToggleTheaterMode={() => setIsTheaterMode((prev) => !prev)}
                        onUserScrollingChange={setIsLyricsScrolling}
                      />
                    </div>
                  ) : (
                    <FullScreenQueuePanel
                      queue={queue}
                      currentSong={currentSong}
                      currentSongIndex={currentSongIndex}
                      favorites={favorites}
                      history={history}
                      playSong={playSong}
                      cleanTitle={cleanTitle}
                      onRemove={removeFromQueue}
                      onReorder={reorderQueue}
                      className="pt-2 pb-20"
                    />
                  )}
                </div>
              </div>

              {/* Mobile Full-Bleed Translucent Lyrics Experience vs Queue Sheet */}
              <AnimatePresence>
                {mobileSheetOpen && mobileSheetTab === 'lyrics' && (
                  <m.div
                    key="mobile-lyrics"
                    initial={{ opacity: 0, transform: 'translate3d(0, 100%, 0)' }}
                    animate={{ opacity: 1, transform: 'translate3d(0, 0, 0)' }}
                    exit={{
                      opacity: 0,
                      transform: 'translate3d(0, 100%, 0)',
                      transition: { duration: 0.2, ease: EASE_EXIT_BEZIER },
                    }}
                    transition={{ duration: 0.28, ease: EASE_DRAWER_BEZIER }}
                    className="md:hidden fixed inset-0 z-50"
                  >
                    <FullScreenMobileLyricsView
                      currentSong={currentSong}
                      cleanTitle={cleanTitle}
                      isPlaying={isPlaying}
                      isActiveView={isVisible && mobileSheetOpen && mobileSheetTab === 'lyrics'}
                      onTogglePlayPause={togglePlayPause}
                      onPrevious={playPreviousSong}
                      onNext={playNextSong}
                      onSwitchToQueue={() => setMobileSheetTab('queue')}
                      onClose={() => setMobileSheetOpen(false)}
                      onUserScrollingChange={setIsLyricsScrolling}
                    />
                  </m.div>
                )}

                {mobileSheetOpen && mobileSheetTab === 'queue' && (
                  <m.div
                    key="mobile-queue"
                    initial={{ transform: 'translate3d(0, 100%, 0)' }}
                    animate={{ transform: 'translate3d(0, 0, 0)' }}
                    exit={{
                      transform: 'translate3d(0, 100%, 0)',
                      transition: { duration: 0.2, ease: EASE_EXIT_BEZIER },
                    }}
                    transition={{ duration: 0.3, ease: EASE_DRAWER_BEZIER }}
                    className="md:hidden fixed inset-0 z-50 bg-[#0B0B0E]/92 flex flex-col overflow-hidden"
                  >
                    <div
                      onClick={() => setMobileSheetOpen(false)}
                      className="relative z-10 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] bg-white/5 border-b border-white/10 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMobileSheetOpen(false);
                        }}
                        className="min-w-[32px] min-h-[32px] p-1 rounded-full text-gray-300 hover:text-white cursor-pointer"
                        aria-label="Collapse queue sheet"
                      >
                        <MdKeyboardArrowDown size={26} />
                      </button>

                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <SafeImage
                          src={currentSong?.image}
                          alt="Now Playing Thumbnail"
                          width="40"
                          height="40"
                          iconSize={16}
                          className="w-10 h-10 rounded-lg object-cover flex-shrink-0 bg-white/5 shadow-md"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-white truncate">
                            {cleanTitle(currentSong?.title) || 'No song'}
                          </p>
                          <p className="text-[11px] text-gray-400 truncate">
                            {currentSong?.artist || 'RhythmBox'}
                          </p>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-1 flex-shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={togglePlayPause}
                          className="min-w-[32px] min-h-[32px] p-2 rounded-full text-white hover:bg-white/10 cursor-pointer"
                          aria-label={isPlaying ? 'Pause' : 'Play'}
                        >
                          {isPlaying ? <FaPause size={14} /> : <FaPlay size={14} className="pl-0.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={playNextSong}
                          className="min-w-[32px] min-h-[32px] p-2 rounded-full text-white hover:bg-white/10 cursor-pointer"
                          aria-label="Next song"
                        >
                          <MdSkipNext size={22} />
                        </button>
                      </div>
                    </div>

                    <div className="relative z-10 flex items-center justify-center py-2 px-4 border-b border-white/10 bg-black/30 flex-shrink-0">
                      <div className="rb-glass-pill rb-pill-refract inline-flex items-center bg-white/12 p-1 rounded-full border border-white/15 shadow-inner">
                        <button
                          type="button"
                          onClick={() => setMobileSheetTab('queue')}
                          className="min-h-[30px] px-5 py-1.5 rounded-full text-xs uppercase tracking-wider font-bold bg-white text-black shadow-md cursor-pointer"
                        >
                          Up next ({queue.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMobileSheetTab('lyrics')}
                          className="min-h-[30px] px-5 py-1.5 rounded-full text-xs uppercase tracking-wider font-bold text-white/70 hover:text-white flex items-center gap-1.5 cursor-pointer"
                        >
                          <MdOutlineLyrics size={14} />
                          Lyrics
                        </button>
                      </div>
                    </div>

                    <FullScreenQueuePanel
                      queue={queue}
                      currentSong={currentSong}
                      currentSongIndex={currentSongIndex}
                      favorites={favorites}
                      history={history}
                      playSong={playSong}
                      cleanTitle={cleanTitle}
                      onRemove={removeFromQueue}
                      onReorder={reorderQueue}
                      onClear={clearQueue}
                      onSave={handleSaveQueue}
                      showHeader
                      className="px-4 py-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
                    />
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </LazyMotion>
  );
};

export default React.memo(FullScreenPlayer);
