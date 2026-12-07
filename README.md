# 🎵 RhythmBox

A modern, customizable Progressive Web Application (PWA) for music streaming built with **React 19**, **Vite 7**, and **Tailwind CSS v4**.

![React](https://img.shields.io/badge/React-19.1-blue) ![Vite](https://img.shields.io/badge/Vite-7.3-purple) ![Tailwind](https://img.shields.io/badge/Tailwind-4.1-cyan) ![Vitest](https://img.shields.io/badge/Tests-Vitest%20%2B%20Playwright-green)

## ✨ Features

### 🎨 UI/UX & Customization
- **Dual Surface Engine**: Switch live between **Simple (Minimal Solid)** (default) and translucent **Liquid Glass** with configurable blur strength (**Subtle 8px**, **Balanced 20px**, **Deep 40px**).
- **Theme Engine**: Choose between **Midnight Dark**, **AMOLED Black**, **Pure White**, or **Follow System** with zero-flash pre-paint initialization.
- **Accent Colors & Album Sync**: Six curated accent palettes plus **Album Sync** dynamic accent extraction from active track artwork.
- **Responsive Experience**: Full-height collapsible desktop sidebar + floating player dock; mobile dual floating capsules, YouTube Music-inspired Quick Picks + Speed Dial, swipeable mini-player, and drill-down mobile Settings.

### 🎧 Audio Engine & Playback
- **Single-Element Engine (`audioEngine.js`)**: Monotonic session guarding, audio prefetching, playback speed controls (`0.75x`–`1.5x`), volume normalization, and Web Audio integration.
- **5-Band Equalizer**: Built-in DSP equalizer presets (`Flat`, `Bass Boost`, `Vocal`, `Pop`, `Rock`, `Electronic`, `Treble`) and real-time custom bands.
- **Synchronized Lyrics**: Multi-provider synced LRC/TTML lyrics with optional word-by-word karaoke highlighting, custom text scaling, and fluid artwork backdrops.
- **Sleep Timer**: Countdown presets, custom durations, and stop-at-end-of-song mode with smooth fade-out.
- **Media Session & Shortcuts**: OS lock-screen controls plus keyboard shortcuts (`Ctrl+K` or `/` for Spotlight Search, `Space`, `J`/`L`, `N`/`P`, `F`, `M`, `?` for help).

### 📚 Library, Offline & Discovery
- **Custom Playlists**: Create, rename, duplicate, drag-and-drop reorder tracks, and share collections via URL-encoded links.
- **Offline Downloads**: Save tracks into Cache API storage for offline playback or export `.m4a` files from `/downloads`.
- **Personalized Home & Deep Links**: Client-side mood filters and algorithmic "For You" mixes alongside dedicated Artist (`/artist/:id`), Album (`/album/:id`), Playlist (`/playlist/:id`), Favorites, and History views.
- **Data Portability**: JSON backup export/import for playlists, favorites, history, equalizer presets, and appearance preferences.

---

## 🛠️ Tech Stack

- **React 19.1** & **React Router DOM 7**
- **Vite 7** & **Tailwind CSS v4** (`@tailwindcss/postcss`)
- **Framer Motion** (`LazyMotion` + `domAnimation`)
- **@dnd-kit** (`@dnd-kit/core`, `@dnd-kit/sortable`)
- **Native `fetch` SWR Client** + Vercel Serverless Proxy (`api/proxy.js`)
- **Vite PWA (`vite-plugin-pwa`)** with Workbox offline caching
- **Testing & CI**: Vitest, Playwright, ESLint 9, GitHub Actions

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** 18+ (20/22 recommended)
- **npm**

### Installation & Local Development
```bash
git clone https://github.com/JatinSharma09/RhythmBox.git
cd RhythmBox
npm install
npm run dev
```

### Scripts
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server with `/api` proxy |
| `npm run build` | Build production bundle and PWA service worker into `dist/` |
| `npm run preview` | Preview the built production app locally |
| `npm test` | Run Vitest unit & integration test suite (`src/**/*.test.*`) |
| `npm run lint` | Run ESLint across the repository |
| `npm run test:e2e` | Run Playwright E2E smoke tests (`tests/e2e/smoke.spec.js`) |

---

## 📁 Project Structure

```text
RhythmBox/
├── .github/workflows/ci.yml   # GitHub Actions pipeline (test, lint, build, Playwright)
├── api/proxy.js               # Vercel serverless proxy with edge caching
├── docs/
│   ├── AUDIT.md               # Phase 0 baseline audit & engineering roadmap
│   └── PERFORMANCE.md         # v2.0 bundle & Lighthouse benchmark report
├── public/                    # Favicon and robots.txt
├── src/
│   ├── components/            # Player, FullScreenPlayer, Sidebar, Navbar, Cards, EQ, Lyrics, SafeImage, etc.
│   ├── context/               # PlayerContext, AudioPlaybackStateContext, ToastContext
│   ├── hooks/                 # useLyrics, useVirtualizer
│   ├── pages/                 # Home, Explore, Playlists, PlaylistDetail, ArtistDetail, AlbumDetail, Downloads, Settings, etc.
│   ├── services/              # apiClient, audioEngine, equalizer, lyricsService, mixEngine, offlineDownloads, settingsManager, sleepTimer
│   └── utils/                 # a11y, artworkColors, documentTitle, playlistShare, songUtils, theme
├── tests/e2e/                 # Playwright end-to-end smoke tests
├── playwright.config.js
├── vercel.json                # Security headers, CSP & API/SPA rewrites
└── vite.config.js
```

---

## 🔒 Deploy to Vercel

[vercel.json](vercel.json) configures immutable caching for `/assets/*`, CSP & security headers, `/api/(.*)` routing to `api/proxy.js`, and SPA rewrites to `index.html`:

1. Import the GitHub repository in Vercel (framework preset: **Vite**).
2. Optionally set `SAAVN_API_URL` if using a self-hosted upstream API mirror.
3. Deploy — Vite builds `dist/` and registers the Workbox service worker automatically.

---

## 🤝 Contributing & License

Contributions and issues are welcome via GitHub. Open source under the [MIT License](LICENSE).

**Made with ❤️ by Jatin Sharma**
