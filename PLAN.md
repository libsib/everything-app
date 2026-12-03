# Everything — Roadmap & Active Work Plan

> Living tracker for upcoming features, requirements, architecture decisions, and live status so any agent or contributor can pick up work without losing context.

## Current Target: **v0.5.0** — Image Tools, More PDF/Audio Tools, Share Receiver & Polish

| Workstream                                      | Status | Target | Notes                                                                   |
| ----------------------------------------------- | ------ | ------ | ----------------------------------------------------------------------- |
| 0. Shared groundwork (`core/media`, `PageGrid`) | `done` | v0.5.0 | `transformImage`, `saveImageToGallery`, `pickAudioFile`, shared grid    |
| 1. Image Convert & Resize (`image-convert`)     | `done` | v0.5.0 | JPEG / PNG / WebP, max edge resize, quality presets, batch output       |
| 2. PDF → Images (`pdf-to-images`)               | `done` | v0.5.0 | Page grid selection, Standard/High resolution, JPEG/PNG export          |
| 3. Rotate PDF (`pdf-rotate`)                    | `done` | v0.5.0 | Visual rotated page grid, 90° CW / 180° / 90° CCW, save via `pdf-lib`   |
| 4. Compress Audio (`audio-compress`)            | `done` | v0.5.0 | `react-native-compressor` `Audio.compress` + Voice / Balanced / High    |
| 5. Share-to-Everything (`expo-sharing`)         | `done` | v0.5.0 | Android incoming share intents + chooser modal + deep-link route params |
| 6. App Icon, Splash & GitHub Actions CI         | `done` | v0.5.0 | Custom generated icon/splash assets + PR lint/typecheck/fmt workflow    |

---

## 0. Shared groundwork — `done`

- [x] Generalize `src/core/media/image.ts` (`transformImage` supporting `JPEG`, `PNG`, `WEBP` + `toJpeg` wrapper)
- [x] Add `pickAudioFile` in `src/core/media/pickFiles.ts`
- [x] Add `saveImageToGallery` in `src/core/media/export.ts` + update `app.json` `expo-media-library` `granularPermissions` to `["video", "photo"]`
- [x] Move `renderThumbnails` / `renderPdfPage` + `usePdfPreview` + `degrees` export into `src/core/pdf/`
- [x] Move `PageGrid` into `src/core/ui/` with optional rotation/badge display

## 1. Image Convert & Resize (`image-convert`) — `done`

**Category:** `image` · **Route:** `/tools/image-convert`

- [x] Pick 1 or more images (`pickImages`)
- [x] Format selector (`JPEG`, `PNG`, `WEBP`) + Max dimension (`Original`, `2048px`, `1080px`, `720px`) + Quality (`Strong`, `Balanced`, `High`)
- [x] Batch process with progress bar, total size before → after, Share / Save to folder / Save to gallery

## 2. PDF → Images (`pdf-to-images`) — `done`

**Category:** `pdf` · **Route:** `/tools/pdf-to-images`

- [x] Pick PDF, show `PageGrid` for page selection (with Select all / Clear)
- [x] Resolution (`Standard 1200px`, `High 2400px`) and Format (`JPEG`, `PNG`)
- [x] Render selected pages sequentially with progress, `OutputCard` + Save to gallery

## 3. Rotate PDF (`pdf-rotate`) — `done`

**Category:** `pdf` · **Route:** `/tools/pdf-rotate`

- [x] Pick PDF, show `PageGrid` with live visual rotation preview per page
- [x] Tap page to cycle rotation or apply `All +90°` / `All 180°` / `Reset`
- [x] Save rotated PDF via `@cantoo/pdf-lib` (`page.setRotation(degrees(...))`), Share / Save to folder

## 4. Compress Audio (`audio-compress`) — `done`

**Category:** `audio` · **Route:** `/tools/audio-compress`

- [x] Pick audio file (`pickAudioFile`)
- [x] Quality presets (`Voice`, `Balanced`, `High`) via `react-native-compressor` `Audio.compress`
- [x] Show before → after size + `% smaller` (with no-gain guard), Share / Save to folder

## 5. Share-to-Everything (`expo-sharing` incoming intents) — `done`

- [x] Enable `expo-sharing` Android incoming share intents (`text/plain`, `application/pdf`, `video/*`, `image/*`, `audio/*`) in `app.json`
- [x] Global incoming share handler in `_layout.tsx` + `ShareChooserModal` using `useIncomingShare()`:
  - [x] Shared URL → **Download video** (`/tools/video-download?sharedUrl=...`)
  - [x] Shared video → chooser for **Compress video**, **Cut clip**, **Extract audio**
  - [x] Shared PDF(s) → chooser for **Merge**, **Split**, **PDF → Images**, **Rotate**, **Compress**
  - [x] Shared image(s) → chooser for **Compress & convert**, **Images → PDF**
  - [x] Shared audio → **Compress audio**
- [x] Support `shared` / `sharedUrl` params across all 12 tool screens

## 6. App Icon, Splash & CI — `done`

- [x] Generate custom cohesive icon, Android adaptive foreground/background/monochrome, and splash assets in `assets/`
- [x] Configure `splash` and adaptive icon background `#2563EB` in `app.json`
- [x] Add `.github/workflows/ci.yml` running `bun run lint`, `bun run typecheck`, `bun run fmt:check` on PRs & `main`

---

## Completed Milestones

- **v0.4.0** (`15a3170`) — **Cut clip** (`modules/video-trim`), **Download video** (`modules/yt-dlp`), `PLAN.md`, GitHub Release `v0.4.0`.
- **v0.3.0** (`a1a1682`) — Slide-out sections sidebar (`Sidebar.tsx`), **Extract audio** (`modules/audio-extract`), local release keystore + `withAndroidReleaseSigning` plugin, GitHub Release `v0.3.0`.
- **v0.2.0** (`c958a87`) — **Merge PDFs**, **Split PDF**, **Images → PDF**, **Compress PDF**, category-grouped home screen.
- **v0.1.x** (`490f251`) — **Compress video**, feature-isolated architecture, local APK build script.
