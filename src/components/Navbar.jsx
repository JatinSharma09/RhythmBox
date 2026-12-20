import React, { useMemo } from "react";
import { MdSearch, MdSettings } from "react-icons/md";
import { useNavigate } from "react-router-dom";
import { usePlayerDispatch } from "../context/PlayerContext";
import { createPointerSheenHandler } from "../utils/pointerSheen";

const Navbar = () => {
  const navigate = useNavigate();
  const { setIsCommandOpen } = usePlayerDispatch();
  const handlePointerMove = useMemo(() => createPointerSheenHandler(), []);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning";
    if (hour < 18) return "Good Afternoon";
    return "Good Evening";
  };

  return (
    <header
      onPointerMove={handlePointerMove}
      className="h-14 md:h-16 flex items-center justify-between gap-3 px-4 md:px-8 rb-chrome rb-pointer-glass border-b border-line/70 z-30 sticky top-0 transition-colors duration-200 flex-shrink-0"
    >
      {/* Greeting (Desktop) / Compact Brand (Mobile) */}
      <div className="flex items-center md:flex-1 min-w-0 flex-shrink-0">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="md:hidden flex items-center gap-2 font-display font-extrabold text-base text-ink tracking-tight cursor-pointer whitespace-nowrap"
        >
          <img
            src="/favicon.svg"
            alt=""
            width="24"
            height="24"
            decoding="async"
            className="w-6 h-6 rounded-lg flex-shrink-0"
          />
          <span>RhythmBox</span>
        </button>
        <h1 className="hidden md:block text-xl lg:text-2xl font-display font-bold text-ink tracking-tight truncate">
          {getGreeting()}
        </h1>
      </div>

      {/* Quick Search / Command Trigger */}
      <div className="flex items-center flex-1 md:flex-initial md:w-full md:max-w-md min-w-0">
        <button
          type="button"
          onClick={() => setIsCommandOpen(true)}
          aria-label="Open quick search"
          className="rb-glass-pill rb-pill-refract flex items-center justify-between gap-2 bg-tint hover:bg-tint-hover border border-line hover:border-line-strong rounded-full px-3.5 py-2 md:px-4 w-full transition-colors cursor-pointer group"
        >
          <span className="flex items-center gap-2 min-w-0">
            <MdSearch
              className="text-ink-muted group-hover:text-primary transition-colors flex-shrink-0"
              size={18}
            />
            <span className="md:hidden text-xs text-ink-muted font-medium truncate">
              Search...
            </span>
            <span className="hidden md:inline text-sm text-ink-muted font-medium group-hover:text-ink transition-colors truncate">
              Search songs, artists...
            </span>
          </span>
          <kbd className="hidden lg:inline-flex items-center px-2 py-0.5 rounded-md bg-elevated border border-line text-[10px] font-mono font-semibold text-ink-subtle flex-shrink-0">
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Right Side: Single Settings button on mobile, intentionally empty on desktop */}
      <div className="flex items-center justify-end md:flex-1 flex-shrink-0">
        <button
          type="button"
          onClick={() => navigate("/settings")}
          aria-label="Settings"
          title="Settings"
          className="md:hidden rb-glass-pill rb-pill-refract flex items-center justify-center w-9 h-9 rounded-full bg-tint hover:bg-tint-hover text-ink-muted hover:text-ink transition-colors border border-line cursor-pointer"
        >
          <MdSettings size={18} />
        </button>
      </div>
    </header>
  );
};

export default Navbar;
