# Changelog

All notable changes to **RhythmBox** on branch `upgrade/v2` are documented below.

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
