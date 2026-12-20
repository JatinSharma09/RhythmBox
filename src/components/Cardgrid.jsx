import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Card from "./Card";
import CardSkeleton from "./CardSkeleton";
import { MdChevronLeft, MdChevronRight } from "react-icons/md";

const CardGrid = ({ Data, title, loading = false, playSong, cleanTitle }) => {
  const dataToRender = useMemo(() => Data || [], [Data]);
  const [cardsPerPage, setCardsPerPage] = useState(6);
  const [currentPage, setCurrentPage] = useState(0);

  const mobileScrollerRef = useRef(null);
  const mobileCardRefs = useRef([]);
  const rafRef = useRef(null);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1280) {
        setCardsPerPage(6);
      } else if (window.innerWidth >= 1024) {
        setCardsPerPage(4);
      } else {
        setCardsPerPage(6);
      }
      setCurrentPage(0);
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const pages = useMemo(() => {
    const result = [];
    for (let i = 0; i < dataToRender.length; i += cardsPerPage) {
      result.push(dataToRender.slice(i, i + cardsPerPage));
    }
    return result;
  }, [dataToRender, cardsPerPage]);

  const totalPages = pages.length;

  const updateMobileCarouselVisuals = useCallback(() => {
    const scroller = mobileScrollerRef.current;
    if (!scroller) return;

    const maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    const left = scroller.scrollLeft;

    // Dynamic left/right fade masks based on scroll edges
    const hasLeft = left > 4;
    const hasRight = left < maxScroll - 4;
    let mask = "none";
    if (hasLeft && hasRight) {
      mask = "linear-gradient(to right, transparent 0%, #000 8%, #000 90%, transparent 100%)";
    } else if (hasRight) {
      mask = "linear-gradient(to right, #000 0%, #000 88%, transparent 100%)";
    } else if (hasLeft) {
      mask = "linear-gradient(to right, transparent 0%, #000 10%, #000 100%)";
    }
    scroller.style.webkitMaskImage = mask;
    scroller.style.maskImage = mask;

    // Skip subtle edge lift/fade on lite motion tier or reduced motion
    const motionTier =
      typeof document !== "undefined" ? document.documentElement.dataset.motionTier : "high";
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (motionTier === "lite" || reduced) {
      mobileCardRefs.current.forEach((el) => {
        if (!el) return;
        el.style.transform = "";
        el.style.opacity = "";
      });
      return;
    }

    const scrollerRect = scroller.getBoundingClientRect();
    const fadeZone = Math.max(48, scrollerRect.width * 0.2);

    mobileCardRefs.current.forEach((el) => {
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const leftOverflow = Math.max(0, scrollerRect.left + 8 - rect.left);
      const rightOverflow = Math.max(0, rect.right - (scrollerRect.right - 8));
      const edgeAmount = Math.min(1, Math.max(leftOverflow, rightOverflow) / (rect.width + fadeZone * 0.25));
      const scale = 1 - edgeAmount * 0.055;
      const liftY = edgeAmount * 4;
      const opacity = 1 - edgeAmount * 0.24;

      el.style.transform = `translate3d(0, ${liftY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
      el.style.opacity = opacity.toFixed(3);
    });
  }, []);

  const handleMobileScroll = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      updateMobileCarouselVisuals();
    });
  }, [updateMobileCarouselVisuals]);

  useEffect(() => {
    if (loading || dataToRender.length === 0) return undefined;
    const id = requestAnimationFrame(updateMobileCarouselVisuals);
    window.addEventListener("resize", handleMobileScroll);
    return () => {
      cancelAnimationFrame(id);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      window.removeEventListener("resize", handleMobileScroll);
    };
  }, [loading, dataToRender.length, updateMobileCarouselVisuals, handleMobileScroll]);

  const nextPage = () => {
    if (currentPage < totalPages - 1) {
      setCurrentPage((prev) => prev + 1);
    }
  };

  const prevPage = () => {
    if (currentPage > 0) {
      setCurrentPage((prev) => prev - 1);
    }
  };

  const mobileItems = dataToRender.slice(0, 16);
  const desktopHasPrev = currentPage > 0;
  const desktopHasNext = currentPage < totalPages - 1;
  const desktopMask =
    desktopHasPrev && desktopHasNext
      ? "linear-gradient(to right, transparent 0%, #000 3%, #000 97%, transparent 100%)"
      : desktopHasNext
      ? "linear-gradient(to right, #000 0%, #000 97%, transparent 100%)"
      : desktopHasPrev
      ? "linear-gradient(to right, transparent 0%, #000 3%, #000 100%)"
      : "none";

  return (
    <div className="w-full content-auto">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl sm:text-2xl md:text-3xl font-display font-bold text-ink tracking-tight">
          {title}
        </h2>

        {!loading && totalPages > 1 && (
          <div className="hidden sm:flex items-center gap-2">
            <span className="text-[11px] font-mono text-ink-subtle mr-1 tabular-nums">
              {currentPage + 1} / {totalPages}
            </span>
            <button
              type="button"
              onClick={prevPage}
              disabled={!desktopHasPrev}
              className={`rb-pressable p-1.5 rounded-full transition-colors border border-line ${
                !desktopHasPrev
                  ? "text-ink-subtle/40 cursor-not-allowed"
                  : "text-ink bg-tint hover:bg-tint-hover cursor-pointer"
              }`}
              aria-label="Previous page"
            >
              <MdChevronLeft size={20} />
            </button>
            <button
              type="button"
              onClick={nextPage}
              disabled={!desktopHasNext}
              className={`rb-pressable p-1.5 rounded-full transition-colors border border-line ${
                !desktopHasNext
                  ? "text-ink-subtle/40 cursor-not-allowed"
                  : "text-ink bg-tint hover:bg-tint-hover cursor-pointer"
              }`}
              aria-label="Next page"
            >
              <MdChevronRight size={20} />
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <>
          {/* Mobile Horizontal Skeleton with Peek */}
          <div className="sm:hidden flex overflow-x-hidden gap-3 pb-2">
            {[...Array(3)].map((_, index) => (
              <div key={`skeleton-mobile-${index}`} className="flex-shrink-0 w-[41vw] min-w-[144px] max-w-[164px]">
                <CardSkeleton compact={false} />
              </div>
            ))}
          </div>

          <div className="hidden sm:grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
            {[...Array(6)].map((_, index) => (
              <CardSkeleton key={`skeleton-desktop-${index}`} compact={false} />
            ))}
          </div>
        </>
      ) : (
        <>
          {/* Mobile: Apple-Style Snap Carousel with Peek, Edge Fade & Subtle Lift */}
          <div
            ref={mobileScrollerRef}
            onScroll={handleMobileScroll}
            className="sm:hidden flex overflow-x-auto snap-x snap-mandatory gap-3 no-scrollbar pt-1 pb-3 -mx-4 px-4 pr-10 scroll-px-4 overscroll-x-contain"
          >
            {mobileItems.map((item, index) => (
              <div
                key={`mob-trend-${item.id || index}`}
                ref={(el) => {
                  mobileCardRefs.current[index] = el;
                }}
                style={index < 6 ? { "--stagger-i": index } : undefined}
                className={`flex-shrink-0 w-[41vw] min-w-[144px] max-w-[164px] snap-start origin-bottom ${
                  index < 6 ? "rb-card-stagger" : ""
                }`}
              >
                <Card
                  songData={item}
                  compact={false}
                  playSong={playSong}
                  cleanTitle={cleanTitle}
                />
              </div>
            ))}
          </div>

          {/* Desktop/Tablet: Interruptible GPU Sliding Track with Edge Fade */}
          <div
            className="hidden sm:block w-full overflow-hidden py-2 -my-2"
            style={{
              WebkitMaskImage: desktopMask,
              maskImage: desktopMask,
            }}
          >
            <div
              className="flex transition-transform duration-[380ms] ease-[var(--ease-drawer)]"
              style={{ transform: `translate3d(-${currentPage * 100}%, 0, 0)` }}
            >
              {pages.map((pageCards, pageIdx) => (
                <div
                  key={`page-${pageIdx}`}
                  aria-hidden={pageIdx !== currentPage}
                  className="w-full flex-shrink-0 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4 px-0.5"
                >
                  {pageCards.map((item, index) => (
                    <div
                      key={`card-${pageIdx}-${item.id || index}`}
                      style={pageIdx === 0 && index < 8 ? { "--stagger-i": index } : undefined}
                      className={`w-full ${pageIdx === 0 && index < 8 ? "rb-card-stagger" : ""}`}
                    >
                      <Card
                        songData={item}
                        compact={false}
                        playSong={playSong}
                        cleanTitle={cleanTitle}
                      />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default CardGrid;
