import React, { useState, useEffect } from "react";
import Card from "./Card";
import CardSkeleton from "./CardSkeleton";
import { MdChevronLeft, MdChevronRight } from "react-icons/md";
import { m, AnimatePresence } from "framer-motion";

const CardGrid = ({ Data, title, loading = false, playSong, cleanTitle }) => {
  const dataToRender = Data || [];
  const [cardsPerPage, setCardsPerPage] = useState(6);
  const [currentPage, setCurrentPage] = useState(0);
  const [direction, setDirection] = useState(0);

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

  const totalPages = Math.ceil(dataToRender.length / cardsPerPage);

  const nextPage = () => {
    if (currentPage < totalPages - 1) {
      setDirection(1);
      setCurrentPage((prev) => prev + 1);
    }
  };

  const prevPage = () => {
    if (currentPage > 0) {
      setDirection(-1);
      setCurrentPage((prev) => prev - 1);
    }
  };

  const currentCards = dataToRender.slice(
    currentPage * cardsPerPage,
    (currentPage + 1) * cardsPerPage
  );

  const variants = {
    enter: (dir) => ({
      transform: `translate3d(${dir > 0 ? 36 : -36}px, 0, 0)`,
      opacity: 0,
    }),
    center: {
      transform: "translate3d(0, 0, 0)",
      opacity: 1,
    },
    exit: (dir) => ({
      transform: `translate3d(${dir > 0 ? -36 : 36}px, 0, 0)`,
      opacity: 0,
    }),
  };

  return (
    <div className="w-full content-auto">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl sm:text-2xl md:text-3xl font-display font-bold text-ink tracking-tight">
          {title}
        </h2>

        {!loading && dataToRender.length > cardsPerPage && (
          <div className="hidden sm:flex items-center gap-2">
            <span className="text-[11px] font-mono text-ink-subtle mr-1 tabular-nums">
              {currentPage + 1} / {totalPages}
            </span>
            <button
              type="button"
              onClick={prevPage}
              disabled={currentPage === 0}
              className={`p-1.5 rounded-full transition-colors border border-line ${
                currentPage === 0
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
              disabled={currentPage >= totalPages - 1}
              className={`p-1.5 rounded-full transition-colors border border-line ${
                currentPage >= totalPages - 1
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
          {/* Mobile Horizontal Skeleton */}
          <div className="sm:hidden flex overflow-x-hidden gap-3 pb-2">
            {[...Array(3)].map((_, index) => (
              <div key={`skeleton-mobile-${index}`} className="flex-shrink-0 w-36">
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
          {/* Mobile: YouTube Music Horizontal Cover Carousel */}
          <div className="sm:hidden flex overflow-x-auto snap-x snap-mandatory gap-3 no-scrollbar pt-1 pb-3 -mx-4 px-4 scroll-px-4">
            {dataToRender.slice(0, 16).map((item, index) => (
              <div
                key={`mob-trend-${item.id || index}`}
                style={index < 6 ? { "--stagger-i": index } : undefined}
                className={`flex-shrink-0 w-36 snap-start ${index < 6 ? "rb-card-stagger" : ""}`}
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

          {/* Desktop/Tablet: Smooth Animated Grid */}
          <div className="hidden sm:block w-full">
            <AnimatePresence mode="wait" custom={direction} initial={false}>
              <m.div
                key={`desktop-${currentPage}`}
                custom={direction}
                variants={variants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ type: "tween", ease: [0.23, 1, 0.32, 1], duration: 0.2 }}
                className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4"
              >
                {currentCards.map((item, index) => (
                  <div
                    key={`${currentPage}-${index}`}
                    style={index < 8 ? { "--stagger-i": index } : undefined}
                    className={`w-full ${index < 8 ? "rb-card-stagger" : ""}`}
                  >
                    <Card
                      songData={item}
                      compact={false}
                      playSong={playSong}
                      cleanTitle={cleanTitle}
                    />
                  </div>
                ))}
              </m.div>
            </AnimatePresence>
          </div>
        </>
      )}
    </div>
  );
};

export default CardGrid;
