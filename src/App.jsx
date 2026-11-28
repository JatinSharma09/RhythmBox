import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { LazyMotion, domAnimation } from "framer-motion";
import { PlayerProvider } from "./context/PlayerContext";
import Sidebar from "./components/Sidebar";
import Navbar from "./components/Navbar";
import Player from "./components/Player";
import PageSkeletonFallback from "./components/PageSkeletonFallback";
import ReloadPrompt from "./components/ReloadPrompt";
import ShortcutsModal from "./components/ShortcutsModal";
import DocumentTitleManager from "./components/DocumentTitleManager";

// Route-level code splitting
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
const NotFound = lazy(() => import("./pages/NotFound"));

const App = () => {
  return (
    <LazyMotion features={domAnimation}>
      <PlayerProvider>
        <BrowserRouter>
          <div className="flex h-screen overflow-hidden bg-background">
            {/* Sidebar - responsive desktop / bottom mobile */}
            <Sidebar />

            {/* Main content area */}
            <main className="flex flex-col flex-1 bg-background text-white min-w-0">
              {/* Sticky Navbar */}
              <Navbar />

              {/* Dynamic Route Content with Skeleton Fallbacks */}
              <div className="flex-1 overflow-y-auto">
                <Suspense fallback={<PageSkeletonFallback />}>
                  <Routes>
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
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </div>
            </main>

            {/* Persistent Audio Player */}
            <Player />

            {/* In-App PWA Update Available Prompt */}
            <ReloadPrompt />

            {/* Global Keyboard Shortcuts Overlay & Dynamic Tab Title */}
            <ShortcutsModal />
            <DocumentTitleManager />
          </div>
        </BrowserRouter>
      </PlayerProvider>
    </LazyMotion>
  );
};

export default App;
