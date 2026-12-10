# Changelog

All notable changes to **RhythmBox** are documented below.

## [2.1.0] - 2026-12-10

### Performance & Visual Fixes (Wave 1)
- Set **Static Ambient Mesh** (`0%` continuous GPU) as the default Fullscreen Player background and added selectable **Artwork Wash (96px)**, **Micro-Lava (15fps)**, **Fluid Mesh**, and **Minimal Dark** presets in Settings and the Fullscreen Player menu.
- Fixed CSS `backdrop-filter` rule ordering in `src/index.css` so **Liquid Glass** (`Subtle`, `Balanced`, `Deep`) renders frosted blur properly across `.rb-dock`, `.rb-panel`, and `.rb-card`.
- Removed 250ms root `PlayerContext` time-tick state updates, added instant `rhythmbox_home_snapshot` hydration with two-phase Home playlist loading, and lazy-loaded `CommandPalette` and `ShortcutsModal`.
- Added `ArrowUp`/`ArrowDown`/`Enter` keyboard navigation and `SafeImage` fallbacks in `CommandPalette` and `Sidebar`, plus real `192x192` and `512x512` PNG PWA icons.

### Gapless Crossfade, Smart Radio & Position Resume (Wave 2)
- Upgraded `audioEngine.js` and `equalizer.js` to dual `<audio>` decks with next-track preloading, equal-power crossfade (`Off`, `2s`, `4s`, `6s`), and shared Web Audio EQ/Normalization across both decks.
- Added **Start Radio** in `SongContextMenu.jsx`, `/songs/:id/suggestions` with artist/search fallback in `apiClient.js`, and infinite **Autoplay Similar Tracks** queue continuation in `PlayerContext.jsx`.
- Persisted active playback position (`rhythmbox_last_position`) throttled in `localStorage` and restored position cleanly across page reloads.

### Offline Playlists & Queue Polish (Wave 3)
- Added one-click **Download All** with live progress tracking in `PlaylistDetail.jsx`.
- Added subtle `MdOfflinePin` badges to downloaded tracks across `Card.jsx` and `PlaylistDetail.jsx` backed by a low-overhead `useSyncExternalStore` subscription in `offlineDownloads.js`.
- Added lazy-loaded drag-and-drop **Up Next** queue reordering (`PlayerQueueDrawer.jsx`) in the desktop floating player dock without inflating the startup entry bundle.
- Added production telemetry (`@vercel/analytics` and `@vercel/speed-insights`) to monitor live Core Web Vitals and pageviews across Vercel deployments.

## [2.0.0] - 2026-12-07

### Performance & Architecture (Phase 1)
- Replaced Axios with a native `fetch` client (`src/services/apiClient.js`) supporting Stale-While-Revalidate (SWR) caching, in-flight deduplication, exponential-backoff retries, `AbortController` cancellation, and automatic fallback between `/api` and direct upstream endpoints.
- Added Vercel Edge API proxy (`api/proxy.js`) with `s-maxage=3600` / `stale-while-revalidate=86400` caching headers and CSP/security headers in `vercel.json`.
- Decoupled player state (`PlayerStateContext`, `PlayerDispatchContext`) and high-frequency audio time updates (`audioEngine.subscribeTime`) so progress ticks never re-render the application shell.
- Added route-level `React.lazy` splitting, code-split `FullScreenPlayer`, `LazyMotion` (`domAnimation`), `vite-plugin-pwa` Workbox offline precaching, and Rollup vendor chunking.
- Parallelized Home critical-path requests so Quick Picks and Trending Tracks render without waiting on the full playlist catalog batch.

### Features & Playback (Phase 2)
- Added synchronized multi-provider Lyrics (`src/services/lyricsService.js` + `LyricsPanel.jsx`) supporting TTML, enhanced LRC, word-by-word karaoke highlighting, manual provider selection, and adjustable font scale.
- Added a 5-band Web Audio Equalizer (`src/services/equalizer.js` + `EqualizerPanel.jsx`) with built-in presets and custom sliders.
- Added Sleep Timer (`src/services/sleepTimer.js`) with duration presets, end-of-track stop mode, and smooth fade-out.
- Added Cache API offline track downloads and `.m4a` device export (`src/services/offlineDownloads.js`) with a dedicated `/downloads` manager view.
- Added dedicated Artist (`/artist/:id`), Album (`/album/:id`), and Playlist (`/playlist/:id`) detail pages, custom playlist CRUD + drag-and-drop track reordering + URL-encoded playlist sharing (`src/utils/playlistShare.js`), Queue undo, algorithmic "For You" mixes (`src/services/mixEngine.js`), Spotlight Quick Search (`Ctrl+K` / `/`), Keyboard Shortcuts modal (`?`), and JSON backup export/import.

### UI/UX Redesign
- Introduced live-switchable **Simple (Minimal Solid)** (default) and **Liquid Glass** surface styles with **Subtle (8px)** / **Balanced (20px)** / **Deep (40px)** blur strength, **Midnight Dark / AMOLED Black / Pure White / Follow System** themes, and 6 accent presets plus dynamic **Album Sync** artwork color extraction.
- Built floating player docks (desktop centered over the main stage; mobile floating above the navigation capsule with swipe skip/expand gestures), mobile YouTube Music-style Quick Picks + 3x3 Speed Dial, a mobile drill-down Settings flow, and a redesigned `FullScreenPlayer`.

### Quality, Accessibility & CI (Phase 3)
- Added global `:focus-visible` outlines, a "Skip to main content" landmark link, keyboard activation on interactive cards/rows (`src/utils/a11y.js`), ARIA slider labels (`aria-valuetext`), and polite live track announcements (`DocumentTitleManager.jsx`).
- Updated `ErrorBoundary.jsx` to match active theme tokens and introduced `SafeImage.jsx` for broken/offline artwork fallbacks across cards, hero headers, and players.
- Expanded Vitest unit test coverage (`songUtils`, `a11y`, `apiClient`, `theme`, `settingsManager`, `mixEngine`, `equalizer`, `lyrics`, `documentTitle`), added Playwright desktop/mobile E2E smoke tests (`tests/e2e/smoke.spec.js`), and configured GitHub Actions CI (`.github/workflows/ci.yml`).
