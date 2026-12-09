---
description: RhythmBox v2.0 engineering, UI/theme tokens, accessibility, and verification standards.
---

# RhythmBox Workspace Rules

Follow these standards on every feature, UI update, and bug fix in RhythmBox:

## 1. Architecture & Data Safety
- **Keep Core Engines Decoupled**: Keep playback/DSP logic (`src/services/audioEngine.js`, `src/services/equalizer.js`) and high-frequency time ticks decoupled from shell UI components. Do not block initial Home rendering on secondary playlist batch requests.
- **Backward-Compatible Persistence**: Normalize all stored/API objects safely (`src/utils/songUtils.js`, `src/utils/theme.js`, `src/services/settingsManager.js`) so updates never break existing `rhythmbox_*` `localStorage` data or Cache API downloads.
- **No Secrets in Client Code**: Never commit `.env` files or place private keys/secrets inside `src/`. Use Vercel Environment Variables (read server-side in `api/proxy.js`) for private configuration.

## 2. UI, Theming & Accessibility
- **Use Theme Tokens & Surface Primitives**: Style components with `--rb-*` tokens (`bg-background`, `text-ink`, `text-ink-muted`, `.rb-panel`, `.rb-dock`, `.rb-card`) so **Simple**, **Liquid Glass**, **Midnight Dark**, **AMOLED Black**, and **Pure White** work consistently. Avoid hardcoded `#0F0F0F`/`text-white` outside the dark-locked `FullScreenPlayer`.
- **Resilient Artwork**: Use `SafeImage` (`src/components/SafeImage.jsx`) for song/album/artist/playlist artwork so offline or failed URLs fall back cleanly without broken image icons.
- **Desktop & Mobile Parity**: Test both Desktop (`md:`+) and Mobile (`< 640px`) viewports (floating docks, safe-area spacing, horizontal carousels, and mobile drill-down Settings).
- **Accessibility (100/100 Target)**:
  - Use `getInteractiveProps` (`src/utils/a11y.js`) on clickable non-button cards/rows.
  - Keep interactive buttons/links at least `24px` tall (`min-h-[24px]`) to pass touch-target checks.
  - Provide `aria-label` and `aria-valuetext` on sliders and controls, and preserve `:focus-visible` outlines.

## 3. Performance Optimization Standards
- **Eliminate Waterfalls & Trim Startup Bundles**:
  - Never block above-the-fold Home rendering on secondary batches; load independent requests concurrently via `apiClient.js` (SWR cache + `AbortController`).
  - Lazy-load routes and heavy overlays (`React.lazy` + `Suspense` for `FullScreenPlayer`, `EqualizerPanel`, `Settings`, `@dnd-kit`). Keep Rollup `manualChunks` clean in `vite.config.js`.
- **Prevent Re-Render Storms**:
  - Keep 60fps time ticks inside `audioEngine.subscribeTime` consumers (`PlayerProgressBar`, `FullScreenProgressBar`) — never pass `currentTime` through root UI shells.
  - Separate read state (`usePlayerState`) from actions (`usePlayerDispatch`) and memoize expensive derived lists (`useMemo`).
- **Fast Rendering, Fonts & Media**:
  - Use Framer Motion `LazyMotion` (`domAnimation` + `m`) and animate only GPU-composited properties (`transform`, `opacity`).
  - Apply `.content-auto` (`content-visibility: auto`) on long tracklists/carousels, set explicit `width`/`height` + `decoding="async"` on `SafeImage`, and keep external fonts non-blocking.
  - Inspect `npm run build` chunk sizes whenever adding dependencies or new UI features.

## 4. Code Quality & Verification Gate
- **Reuse Shared Helpers**: Prefer shared utilities (`a11y.js`, `songUtils.js`, `theme.js`, `MediaHeroHeader.jsx`) over duplicating card/row/image logic. Keep components small and clean.
- **Verify Before Finishing**: Run and pass all checks after edits:
  - `npm test` (Vitest unit/integration tests in `src/**/*.test.*`)
  - `npm run lint` (0 ESLint errors/warnings)
  - `npm run build` (clean Vite + Workbox PWA build)
  - `npm run test:e2e` (Playwright smoke tests when changing routes, navigation, player controls, or Settings)
- **Git Workflow**: Branch off up-to-date `main` (`feat/*` or `fix/*`) and verify CI + Vercel Preview before merging to `main`.
