import React, { Suspense, lazy, useState, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { LazyMotion, domAnimation } from "framer-motion";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { PlayerProvider, usePlayerState } from "./context/PlayerContext";
import Sidebar from "./components/Sidebar";
import Navbar from "./components/Navbar";
import Player from "./components/Player";
import PageSkeletonFallback from "./components/PageSkeletonFallback";
import ReloadPrompt from "./components/ReloadPrompt";
import DocumentTitleManager from "./components/DocumentTitleManager";
import ThemeManager from "./components/ThemeManager";

const CommandPalette = lazy(() => import("./components/CommandPalette"));
const ShortcutsModal = lazy(() => import("./components/ShortcutsModal"));

const Home = lazy(() => import("./pages/Home"));
const Explore = lazy(() => import("./pages/Explore"));
const Playlists = lazy(() => import("./pages/Playlists"));
const History = lazy(() => import("./pages/History"));
const Favorites = lazy(() => import("./pages/Favorites"));
const PlaylistDetail = lazy(() => import("./pages/PlaylistDetail"));
const ArtistDetail = lazy(() => import("./pages/ArtistDetail"));
const AlbumDetail = lazy(() => import("./pages/AlbumDetail"));
const Downloads = lazy(() => import("./pages/Downloads"));
const Settings = lazy(() => import("./pages/Settings"));
const ShareTarget = lazy(() => import("./pages/ShareTarget"));
const NotFound = lazy(() => import("./pages/NotFound"));

const OverlayModals = () => {
  const { isCommandOpen, isShortcutsOpen } = usePlayerState();
  const [commandMounted, setCommandMounted] = useState(false);
  const [shortcutsMounted, setShortcutsMounted] = useState(false);

  useEffect(() => {
    if (isCommandOpen) setCommandMounted(true);
  }, [isCommandOpen]);

  useEffect(() => {
    if (isShortcutsOpen) setShortcutsMounted(true);
  }, [isShortcutsOpen]);

  return (
    <Suspense fallback={null}>
      {commandMounted && <CommandPalette />}
      {shortcutsMounted && <ShortcutsModal />}
    </Suspense>
  );
};

const AnimatedRoutes = () => {
  const location = useLocation();
  const [renderKey, setRenderKey] = useState(location.pathname);

  useEffect(() => {
    const canViewTransition =
      typeof document !== "undefined" &&
      typeof document.startViewTransition === "function" &&
      document.documentElement.dataset.motionTier === "high";

    if (canViewTransition && renderKey !== location.pathname) {
      document.startViewTransition(() => {
        setRenderKey(location.pathname);
      });
    } else if (renderKey !== location.pathname) {
      setRenderKey(location.pathname);
    }
  }, [location.pathname, renderKey]);

  return (
    <div key={location.pathname} className="rb-page-enter min-h-full">
      <Routes location={location}>
        <Route path="/" element={<Home />} />
        <Route path="/explore" element={<Explore />} />
        <Route path="/playlists" element={<Playlists />} />
        <Route path="/history" element={<History />} />
        <Route path="/favorites" element={<Favorites />} />
        <Route path="/foryou" element={<Navigate to="/" replace />} />
        <Route path="/playlist/:id" element={<PlaylistDetail />} />
        <Route path="/artist/:id" element={<ArtistDetail />} />
        <Route path="/album/:id" element={<AlbumDetail />} />
        <Route path="/downloads" element={<Downloads />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/share-target" element={<ShareTarget />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  );
};

const isDeployedOrigin =
  import.meta.env.PROD &&
  typeof window !== "undefined" &&
  !/^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);

const App = () => {
  return (
    <LazyMotion features={domAnimation}>
      <PlayerProvider>
        <BrowserRouter>
          <div className="flex h-screen overflow-hidden bg-background text-ink">
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-full focus:bg-primary focus:text-on-primary focus:font-semibold focus:text-xs focus:shadow-lg"
            >
              Skip to main content
            </a>

            {/* Full-Height Left Sidebar / Mobile Floating Nav Capsule */}
            <Sidebar />

            {/* Simple Spacious Main Stage */}
            <main className="flex flex-col flex-1 bg-background text-ink min-w-0 relative">
              <Navbar />

              <div id="main-content" tabIndex={-1} className="flex-1 overflow-y-auto focus:outline-none">
                <Suspense fallback={<PageSkeletonFallback />}>
                  <AnimatedRoutes />
                </Suspense>
              </div>

              {/* Floating Bottom Player Dock centered cleanly over Main Stage */}
              <Player />
            </main>

            {/* In-App PWA Update Available Prompt */}
            <ReloadPrompt />

            {/* Overlays & Headless Sync */}
            <ThemeManager />
            <OverlayModals />
            <DocumentTitleManager />
            {isDeployedOrigin && (
              <>
                <Analytics />
                <SpeedInsights />
              </>
            )}
          </div>
        </BrowserRouter>
      </PlayerProvider>
    </LazyMotion>
  );
};

export default App;
