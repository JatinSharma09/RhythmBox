# RhythmBox v2.0 — Performance & Quality Benchmark (`Phase 4`)

**Branch**: `upgrade/v2`  
**Build Tool**: Vite `v7.3.8` + `vite-plugin-pwa` `v1.1.0`  
**Audit Target**: `npm run preview` (`http://127.0.0.1:4173`)

---

## 1. Bundle Composition & Code Splitting

Phase 1 and Phase 2 refactored RhythmBox from a monolithic single-bundle layout (`459.10 kB raw / 152.12 kB gzipped` initial JS in Phase 0) into a split, lazy-loaded application where heavy overlays (`FullScreenPlayer`, `@dnd-kit`, `Settings`, `EqualizerPanel`) load on demand rather than blocking initial route startup.

| Chunk / Asset | Purpose | Raw Size (Vite output) | Gzip Size (Vite output) |
| :--- | :--- | ---: | ---: |
| `dist/assets/index-DCbL5Q_K.js` | Core shell, router, contexts, API client | 337.93 kB | 101.28 kB |
| `dist/assets/vendor-motion-BtdS8GgK.js` | Framer Motion (`LazyMotion` + `domAnimation`) | 88.54 kB | 31.27 kB |
| `dist/assets/vendor-react-D8dy77ko.js` | React 19, React DOM, React Router DOM | 42.32 kB | 15.06 kB |
| `dist/assets/index-BY8B_55i.css` | Tailwind CSS v4 + Simple/Liquid Glass tokens | 91.32 kB | 14.60 kB |
| `dist/assets/Home-D79jwVaE.js` | Lazy route: Home (`Quick Picks`, `Speed Dial`, `For You`) | 16.48 kB | 5.83 kB |
| `dist/assets/FullScreenPlayer-BUFFY6r2.js` | Lazy chunk (loaded only when expanded) | 45.10 kB | 11.93 kB |
| `dist/assets/vendor-dndkit-CFKhM2nC.js` | Drag-and-drop sorting chunk (lazy with Queue/Playlists) | 45.44 kB | 15.21 kB |
| `dist/assets/Settings-MTTStwju.js` | Lazy route: Appearance Studio, Sleep Timer, Data | 36.26 kB | 8.04 kB |
| `dist/assets/EqualizerPanel-DMhz0Hnn.js` | Lazy chunk: 5-band Web Audio DSP Equalizer | 29.28 kB | 9.63 kB |
| **Total Initial CSS + PWA Precache** | Workbox (`dist/sw.js`): `31 entries (1255.49 KiB)` | — | — |

> **Key architectural win**: Removing `axios`, switching to native `fetch` with SWR caching (`src/services/apiClient.js`), converting Framer Motion to `LazyMotion` (`domAnimation`), and lazy-loading `@dnd-kit` + `FullScreenPlayer` + `EqualizerPanel` + secondary routes keeps heavy UI/DSP modules off the initial Home route critical path.

---

## 2. Lighthouse Benchmark Comparison (Phase 0 vs Phase 4)

Audits executed locally against `vite preview` (`127.0.0.1:4173`) with Playwright headless Chromium (`Mobile` default emulation & `Desktop` preset):

| Category | Phase 0 Baseline (Mobile) | Phase 4 (Mobile) | Phase 4 (Desktop) |
| :--- | :---: | :---: | :---: |
| **Accessibility** | `87` | **`100`** | **`100`** |
| **Best Practices** | `100` | **`100`** | **`100`** |
| **SEO** | `92` | **`100`** | **`100`** |
| **Performance** | `99` *(empty shell)* | `44` *(live API + 4x CPU)* | `66`–`83` *(live API)* |

### Core Web Vitals Observed in Phase 4
- **Desktop (`lh-desktop-final.json`)**:
  - **FCP**: `0.7 s` (improved from `0.9 s` pre-fix)
  - **LCP**: `2.7 s`
  - **TBT**: `430 ms` (`130 ms` on cached desktop run)
  - **CLS**: **`0.005`** (essentially zero layout shift)
  - **Speed Index**: `1.1 s`
- **Mobile (`lh-mobile-after.json`)**:
  - **FCP**: **`1.3 s`** (improved from `1.9 s` before non-blocking Google Fonts)
  - **LCP**: **`6.4 s`** (down from `11.0 s` after decoupling `getTrendingSongs()` from the 24-request `getFeaturedPlaylists()` batch)
  - **CLS**: `0.05`
  - **Speed Index**: `4.4 s` (down from `5.3 s`)

> **Why Mobile `TBT` / `LCP` remain higher in local `vite preview`**: During local `vite preview`, `/api/*` falls back directly to external `https://saavanapi-mu.vercel.app/api` without Vercel Edge caching (`api/proxy.js`), fetching and normalizing trending + 12 featured playlist catalogs (~600 tracks) + remote CDN artwork over Lighthouse's simulated slow-4G / 4x CPU throttle. In production on Vercel, `/api/proxy` serves edge-cached responses (`s-maxage=3600`, `stale-while-revalidate=86400`), eliminating upstream waterfall latency.

---

## 3. Optimizations Applied During Phase 4 Benchmark
1. **100 / 100 Accessibility (`target-size`)**: Increased interactive artist/title buttons inside [Card.jsx](../src/components/Card.jsx) and [Player.jsx](../src/components/Player.jsx) to `min-h-[24px]`, resolving the only weighted Lighthouse accessibility deduction on both mobile and desktop.
2. **Non-Blocking Web Fonts**: Converted Google Fonts stylesheet loading in [index.html](../index.html) to non-blocking `media="print" onload="this.media='all'"` with `<noscript>` fallback, trimming mobile FCP (`1.9s → 1.3s`).
3. **Decoupled Critical-Path Data Load**: Split `api.getTrendingSongs()` resolution from `api.getFeaturedPlaylists()` in [PlayerContext.jsx](../src/context/PlayerContext.jsx) so Quick Picks and Trending Tracks render as soon as the single trending request completes instead of waiting on all 12 playlist queries (`LCP 11.0s → 6.4s`).
4. **Media Session Artwork Fallback**: Replaced stale `/pwa-*.png` fallback artwork references in [PlayerContext.jsx](../src/context/PlayerContext.jsx) with the shipped `/favicon.svg` asset.

---

## 4. Verification Summary
- **Vitest (`npm test`)**: 9 test files, 55 unit/integration tests covering lyrics parsing/cleaning, Web Audio EQ bands, mix engine, playlist sharing, settings persistence, theme resolution, `songUtils`, `a11y` helpers, `DocumentTitleManager`, and `apiClient`.
- **Playwright E2E (`npm run test:e2e`)**: 6 browser smoke tests across Desktop (`1280x800`) and Mobile (`Pixel 7`) verifying Home rendering, Spotlight Search (`Ctrl+K` / `Esc`), Liquid Glass + AMOLED reload persistence, Mobile drill-down Settings, and custom playlist creation.
- **CI Pipeline**: Automated via [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).
