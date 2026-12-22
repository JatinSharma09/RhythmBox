import React from 'react';
import {
  MdFavorite,
  MdFavoriteBorder,
  MdFormatQuote,
  MdEqualizer,
  MdChevronRight,
  MdSkipPrevious,
  MdSkipNext,
  MdShuffle,
  MdRepeat,
  MdRepeatOne,
  MdQueueMusic,
} from 'react-icons/md';
import { FaPlay, FaPause } from 'react-icons/fa6';
import SafeImage from '../SafeImage';
import FullScreenProgressBar from '../FullScreenProgressBar';

const FullScreenArtworkStage = ({
  currentSong,
  cleanTitle,
  isPlaying,
  isFav,
  shuffle,
  repeat,
  isMobileLyricsActive,
  isDesktopLyricsActive,
  onToggleFavorite,
  onTogglePlayPause,
  onPrevious,
  onNext,
  onToggleShuffle,
  onToggleRepeat,
  onGoToArtist,
  onOpenEq,
  onOpenSheetOrTab,
  onPointerMove,
}) => {
  return (
    <div
      className={`flex flex-col w-full h-full md:justify-center md:px-8 lg:px-10 md:py-4 overflow-y-auto no-scrollbar transition-[width] duration-[var(--dur-base)] ease-[var(--ease-spring)] ${
        isDesktopLyricsActive ? 'md:w-[42%] lg:w-[40%]' : 'md:w-[48%]'
      }`}
    >
      <div className="w-full h-full md:h-auto flex flex-col md:items-center md:my-auto">
        {/* Mobile Edge-to-Edge Bleeding Artwork with Smooth Bottom Dissolve */}
        <div className="md:hidden relative w-full flex-1 min-h-[240px] overflow-hidden flex-shrink-0">
          <div
            className="w-full h-full"
            style={{
              WebkitMaskImage:
                'linear-gradient(to bottom, #000 54%, rgba(0,0,0,0.65) 78%, transparent 100%)',
              maskImage:
                'linear-gradient(to bottom, #000 54%, rgba(0,0,0,0.65) 78%, transparent 100%)',
            }}
          >
            <SafeImage
              src={currentSong?.image}
              alt={cleanTitle(currentSong?.title) || 'Song art'}
              width="540"
              height="540"
              iconSize={64}
              decoding="async"
              className="w-full h-full object-cover object-center"
            />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#09090B]/70 via-[#09090B]/25 to-transparent"
          />
        </div>

        {/* Desktop Boxed Album Art */}
        <div className="hidden md:flex items-center justify-center mb-5 lg:mb-6 flex-shrink-0 w-full">
          <div
            className={`aspect-square relative flex items-center justify-center transition-transform duration-[var(--dur-slow)] ease-[var(--ease-spring)] ${
              isDesktopLyricsActive
                ? 'w-[min(30vw,36vh,300px)]'
                : 'w-[min(35vw,39vh,330px)]'
            }`}
          >
            <div
              className="relative z-10 w-full h-full rounded-2xl overflow-hidden shadow-[0_24px_56px_rgba(0,0,0,0.68)] bg-white/5 border border-white/15 transition-transform duration-[var(--dur-slow)] ease-[var(--ease-spring)]"
              style={{ transform: isPlaying ? 'scale(1)' : 'scale(0.94)' }}
            >
              <SafeImage
                src={currentSong?.image}
                alt={cleanTitle(currentSong?.title) || 'Song art'}
                width="360"
                height="360"
                iconSize={56}
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Bottom Control Cluster */}
        <div className="w-full px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] -mt-10 md:mt-0 md:px-0 md:pb-0 md:max-w-[390px] space-y-3 md:space-y-4 flex-shrink-0 relative z-20">
          {/* Song Info + Circular Glass Actions */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <h1 className="text-[21px] sm:text-xl lg:text-2xl font-display font-bold text-white truncate tracking-tight leading-tight">
                {cleanTitle(currentSong?.title) || 'No song playing'}
              </h1>
              <button
                type="button"
                onClick={onGoToArtist}
                className="min-h-[24px] text-sm sm:text-base text-white/75 hover:text-white hover:underline truncate mt-0.5 block max-w-full text-left cursor-pointer"
              >
                {currentSong?.artist || 'RhythmBox'}
              </button>
            </div>

            <div className="flex items-center gap-2.5 flex-shrink-0">
              <button
                type="button"
                onClick={() => onToggleFavorite(currentSong)}
                aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                onPointerMove={onPointerMove}
                className={`rb-fs-pill rb-glass-pill rb-pointer-glass rb-pill-refract w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 cursor-pointer ${
                  isFav ? 'rb-fs-pill-fav' : 'text-white'
                }`}
              >
                <span className="rb-icon-swap">
                  {isFav ? <MdFavorite size={20} /> : <MdFavoriteBorder size={20} />}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenSheetOrTab('lyrics')}
                aria-label="Open Lyrics"
                title="Lyrics"
                onPointerMove={onPointerMove}
                className={`md:hidden rb-fs-pill rb-glass-pill rb-pointer-glass rb-pill-refract w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 cursor-pointer ${
                  isMobileLyricsActive ? 'rb-fs-pill-active' : 'text-white'
                }`}
              >
                <MdFormatQuote size={21} />
              </button>
            </div>
          </div>

          <FullScreenProgressBar />

          {/* Subtle Centered Audio / EQ Quick Button (Mobile) */}
          <div className="md:hidden flex justify-center -my-0.5">
            <button
              type="button"
              onClick={onOpenEq}
              aria-label="Open Sound Equalizer"
              className="min-h-[24px] inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold text-white/75 hover:text-white transition-colors cursor-pointer"
            >
              <MdEqualizer size={13} />
              <span>Audio</span>
              <MdChevronRight size={13} />
            </button>
          </div>

          {/* Primary Transport Row */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onPrevious}
              aria-label="Previous song"
              onPointerMove={onPointerMove}
              className="rb-fs-pill rb-glass-pill rb-pointer-glass w-13 h-13 rounded-full flex items-center justify-center text-white cursor-pointer flex-shrink-0"
            >
              <MdSkipPrevious size={25} />
            </button>

            <button
              type="button"
              onClick={onTogglePlayPause}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              onPointerMove={onPointerMove}
              className="rb-fs-pill rb-fs-pill-primary rb-glass-pill rb-pointer-glass flex-1 h-13 rounded-full flex items-center justify-center text-base font-bold text-white cursor-pointer"
            >
              <span className="rb-icon-swap inline-flex items-center gap-2.5">
                {isPlaying ? (
                  <>
                    <FaPause size={16} />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <FaPlay size={15} className="ml-0.5" />
                    <span>Play</span>
                  </>
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next song"
              onPointerMove={onPointerMove}
              className="rb-fs-pill rb-glass-pill rb-pointer-glass w-13 h-13 rounded-full flex items-center justify-center text-white cursor-pointer flex-shrink-0"
            >
              <MdSkipNext size={25} />
            </button>
          </div>

          {/* Bottom Utility Row */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Toggle shuffle"
              onPointerMove={onPointerMove}
              className={`rb-fs-pill rb-glass-pill rb-pointer-glass flex-1 h-12 md:h-11 rounded-2xl flex items-center justify-center cursor-pointer ${
                shuffle ? 'rb-fs-pill-active' : 'text-white/90'
              }`}
            >
              <MdShuffle size={19} />
            </button>

            <button
              type="button"
              onClick={() => onOpenSheetOrTab('queue')}
              aria-label="Open Queue"
              title="Up Next Queue"
              onPointerMove={onPointerMove}
              className="md:hidden rb-fs-pill rb-glass-pill rb-pointer-glass flex-1 h-12 rounded-2xl flex items-center justify-center text-white/90 cursor-pointer"
            >
              <MdQueueMusic size={21} />
            </button>

            <button
              type="button"
              onClick={onToggleRepeat}
              aria-label="Toggle repeat"
              onPointerMove={onPointerMove}
              className={`rb-fs-pill rb-glass-pill rb-pointer-glass flex-1 h-12 md:h-11 rounded-2xl flex items-center justify-center cursor-pointer ${
                repeat > 0 ? 'rb-fs-pill-active' : 'text-white/90'
              }`}
            >
              {repeat === 2 ? <MdRepeatOne size={19} /> : <MdRepeat size={19} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default React.memo(FullScreenArtworkStage);
