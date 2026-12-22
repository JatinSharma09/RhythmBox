import React, { useState, useRef } from 'react';
import {
  MdKeyboardArrowDown,
  MdTune,
  MdSkipPrevious,
  MdSkipNext,
  MdQueueMusic,
  MdAlbum,
} from 'react-icons/md';
import { FaPlay, FaPause } from 'react-icons/fa6';
import SafeImage from '../SafeImage';
import FullScreenProgressBar from '../FullScreenProgressBar';
import LyricsPanel from '../LyricsPanel';
import { rubberBand } from '../../utils/motion';

/**
 * Full-bleed translucent mobile lyrics view rendered directly over AppleMusicBackground:
 * - Single compact sticky header (44px art + title/artist + Tunes + Collapse chevron)
 * - Generous ~70-75% lyrics viewport with optical CSS mask
 * - Slim docked bottom glass bar (compact scrubber + transport + Queue/Artwork toggle)
 */
const FullScreenMobileLyricsView = ({
  currentSong,
  cleanTitle,
  isPlaying,
  isActiveView,
  onTogglePlayPause,
  onPrevious,
  onNext,
  onSwitchToQueue,
  onClose,
  onUserScrollingChange,
}) => {
  const [lyricsSettingsOpen, setLyricsSettingsOpen] = useState(false);
  const sheetRef = useRef(null);
  const swipeStartRef = useRef(null);

  const handleHeaderTouchStart = (e) => {
    if (e.touches.length !== 1 || lyricsSettingsOpen) return;
    swipeStartRef.current = { y: e.touches[0].clientY, t: performance.now() };
  };

  const handleHeaderTouchMove = (e) => {
    if (!swipeStartRef.current || e.touches.length !== 1 || !sheetRef.current) return;
    const dy = e.touches[0].clientY - swipeStartRef.current.y;
    const offset = dy >= 0 ? dy : rubberBand(dy * 0.2, 20);
    sheetRef.current.style.transition = 'none';
    sheetRef.current.style.transform = `translate3d(0, ${offset}px, 0)`;
  };

  const handleHeaderTouchEnd = (e) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const dy = e.changedTouches[0].clientY - start.y;
    const elapsed = Math.max(1, performance.now() - start.t);
    const vy = dy / elapsed;

    if (sheetRef.current) {
      sheetRef.current.style.transition = 'transform var(--dur-base) var(--ease-drawer)';
      sheetRef.current.style.transform = 'translate3d(0, 0, 0)';
    }

    if (dy > 95 || (vy > 0.16 && dy > 36)) {
      onClose();
    }
  };

  return (
    <div
      ref={sheetRef}
      className="md:hidden fixed inset-0 z-50 flex flex-col overflow-hidden bg-black/25"
    >
      {/* Single Compact Sticky Header with swipe-down dismiss restricted strictly here */}
      <div
        onTouchStart={handleHeaderTouchStart}
        onTouchMove={handleHeaderTouchMove}
        onTouchEnd={handleHeaderTouchEnd}
        className="relative z-30 flex items-center justify-between gap-2.5 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-white/10 bg-black/20 flex-shrink-0 touch-none"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <SafeImage
            src={currentSong?.image}
            alt={cleanTitle(currentSong?.title) || 'Now playing art'}
            width="44"
            height="44"
            iconSize={16}
            decoding="async"
            className="w-11 h-11 rounded-xl object-cover flex-shrink-0 bg-white/10 shadow-md"
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-white truncate leading-tight">
              {cleanTitle(currentSong?.title) || 'No song'}
            </p>
            <p className="text-xs text-white/70 truncate mt-0.5">
              {currentSong?.artist || 'RhythmBox'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            data-lyrics-settings-trigger="true"
            onClick={() => setLyricsSettingsOpen((prev) => !prev)}
            aria-label="Toggle lyrics settings"
            aria-expanded={lyricsSettingsOpen}
            className={`rb-fs-pill rb-glass-pill w-10 h-10 rounded-full flex items-center justify-center cursor-pointer ${
              lyricsSettingsOpen ? 'rb-fs-pill-active' : 'text-white'
            }`}
          >
            <MdTune size={19} />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Back to artwork"
            className="rb-fs-pill rb-glass-pill w-10 h-10 rounded-full flex items-center justify-center text-white cursor-pointer"
          >
            <MdKeyboardArrowDown size={24} />
          </button>
        </div>
      </div>

      {/* Generous Translucent Lyrics Viewport (~70-75% height) */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden">
        <LyricsPanel
          currentSong={currentSong}
          isCompact={true}
          isActiveView={isActiveView}
          hideHeader
          settingsOpen={lyricsSettingsOpen}
          onSettingsOpenChange={setLyricsSettingsOpen}
          onUserScrollingChange={onUserScrollingChange}
        />
      </div>

      {/* Slim Docked Bottom Glass Bar */}
      <div className="relative z-20 px-4 pt-2.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/75 via-black/45 to-transparent border-t border-white/10 space-y-2 flex-shrink-0">
        <FullScreenProgressBar compact />

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Show artwork"
            className="rb-fs-pill rb-glass-pill min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-white/90 cursor-pointer"
          >
            <MdAlbum size={16} />
            <span>Art</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrevious}
              aria-label="Previous song"
              className="rb-fs-pill rb-glass-pill w-10 h-10 rounded-full flex items-center justify-center text-white cursor-pointer"
            >
              <MdSkipPrevious size={21} />
            </button>

            <button
              type="button"
              onClick={onTogglePlayPause}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="rb-fs-pill rb-fs-pill-primary rb-glass-pill w-12 h-12 rounded-full flex items-center justify-center text-white cursor-pointer"
            >
              {isPlaying ? <FaPause size={15} /> : <FaPlay size={14} className="ml-0.5" />}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next song"
              className="rb-fs-pill rb-glass-pill w-10 h-10 rounded-full flex items-center justify-center text-white cursor-pointer"
            >
              <MdSkipNext size={21} />
            </button>
          </div>

          <button
            type="button"
            onClick={onSwitchToQueue}
            aria-label="Show queue"
            className="rb-fs-pill rb-glass-pill min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-white/90 cursor-pointer"
          >
            <MdQueueMusic size={16} />
            <span>Queue</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default React.memo(FullScreenMobileLyricsView);
