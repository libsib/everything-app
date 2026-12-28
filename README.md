<p align="center">
  <img src="apps/mobile/assets/icon.png" width="96" alt="Everything app icon" />
</p>

# Everything

A minimal, privacy-first toolbox: video, PDF, image, and audio tools that run **entirely on your device**, with no uploads and no accounts. It comes as an Android app (`apps/mobile`) and a website (`apps/web`), where 55 of the 58 tools run right in the browser. Both share their logic through `packages/*`.

Built with:

- **App:** Expo (SDK 58), React Native 0.88, Expo Router.
- **Website:** React 19, Vite, TanStack Router, ffmpeg.wasm.
- **Shared:** TypeScript, bun workspaces.

Current version: **0.13.0** · **[Download Android APK (Releases)](https://github.com/libsib/everything-app/releases/latest)**

---

## Screenshots

<p align="center">
  <img width="200" alt="Everything app screenshot 1" src="https://github.com/user-attachments/assets/0a52f682-dacc-4e7b-ad93-270b61bb2821" />
  <img width="200" alt="Everything app screenshot 2" src="https://github.com/user-attachments/assets/218bd1bb-1c2f-49b3-9ac7-574f1d54f8b1" />
  <img width="200" alt="Everything app screenshot 3" src="https://github.com/user-attachments/assets/671617d9-cc90-4c9f-a3ba-8b557cc9a9b0" />
  <img width="200" alt="Everything app screenshot 4" src="https://github.com/user-attachments/assets/139c9c6f-3d39-41d3-b203-c6009e55be8a" />
</p>

---

## Status

### Built

| Area    | Tool                         | What it does                                                                                                                                                                                             | Engine                                                                          |
| ------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Utility | **QR code**                  | Scan QR codes & barcodes with the camera or from a photo (links, Wi-Fi, contacts, phone, email); create QR codes for text, links, Wi-Fi and contacts → PNG. Keeps a searchable history of scanned codes. | `expo-camera` + `qrcode` + `react-native-svg`                                   |
| Utility | **Zip & unzip**              | Pack files into a `.zip`, or open one to preview and extract files (zip-bomb and Zip Slip safe).                                                                                                         | `fflate` (streaming)                                                            |
| Utility | **Currency converter**       | 30 currencies from European Central Bank daily rates, cached for offline use. The only network call: fetching the rate table.                                                                            | Frankfurter API (ECB)                                                           |
| Utility | **Unit converter**           | 12 categories incl. data size and cooking units — offline.                                                                                                                                               | pure TS                                                                         |
| Utility | **Calculators**              | EMI / loan (with yearly breakdown), GST add/remove with CGST/SGST, percentage, age and bill split — offline, ₹ formatting.                                                                               | pure TS                                                                         |
| Utility | **Text tools**               | Word/char counter, case converter, Base64/URL encode, SHA/MD5 of text or files, password & passphrase generator.                                                                                         | `expo-crypto`                                                                   |
| Utility | **Compare text**             | Check if two texts are the same; line diff with changed words highlighted, ignore case / spaces.                                                                                                         | pure TS (Myers diff)                                                            |
| Utility | **Encrypt / decrypt**        | Lock any file or text with a password or a reusable key file. Pick AES-256-GCM, ChaCha20-Poly1305 or XChaCha20-Poly1305; decrypt restores the original file name. Tamper-proof, fully on-device.         | `@noble/ciphers` + local Expo module (native scrypt & AEAD on Android)          |
| Any     | **Compress anything**        | Pick any file (or a gallery photo/video) → opens the matching compressor with the file loaded.                                                                                                           | Routes to the tools below                                                       |
| Any     | **Compress to size**         | Shrink a video, PDF or image to fit under a target MB/KB — picks the settings for you.                                                                                                                   | Wraps the compress tools                                                        |
| Video   | **Compress video**           | Pick a video → Small 480p / Balanced 720p / High 1080p → progress + cancel → save to gallery / share. Shows size estimate and % saved; strips GPS metadata.                                              | `react-native-compressor` (hardware encoders)                                   |
| Video   | **Merge videos**             | Join 2–20 clips in your order; mixed sizes are letterboxed, not stretched. Android only.                                                                                                                 | Local Expo module (Media3 `Transformer` composition)                            |
| Video   | **Cut clip**                 | Preview video on a timeline strip, drag start/end handles (`±0.5s` nudge), toggle audio/loop, and export the trimmed clip.                                                                               | `expo-video` + local Expo module (Media3 `Transformer` / `AVFoundation`)        |
| Video   | **Video to GIF**             | Pick a start point, 2–8 s length, size and fps → palette-optimised animated GIF → share / save to gallery. Android only.                                                                                 | Local Expo module (bundled FFmpeg from `youtubedl-android`)                     |
| Video   | **Grab video frame**         | Scrub a video → save full-resolution stills (JPEG/PNG) → share / gallery.                                                                                                                                | `expo-video` + `expo-video-thumbnails`                                          |
| Video   | **Speed & mute**             | 0.25×–4× speed, remove audio, or reverse a clip. Android only.                                                                                                                                           | Local Expo module (bundled FFmpeg)                                              |
| Video   | **Crop & rotate video**      | Fit to 9:16 / 1:1 / 4:5 / 16:9 — crop to fill or fit with black/white/blurred bars; rotate and flip. Android only.                                                                                       | Local Expo module (bundled FFmpeg)                                              |
| Video   | **Download video**           | Paste a YouTube/web link → Best / 1080p / 720p / 480p / Audio (M4A) → progress + cancel + in-app `yt-dlp` updater. Android only.                                                                         | Local Expo module (`youtubedl-android` + FFmpeg)                                |
| PDF     | **Scan document**            | Camera scan with auto edge detection & crop, multi-page → PDF or images.                                                                                                                                 | ML Kit Document Scanner / VisionKit                                             |
| PDF     | **Sign PDF**                 | Draw a signature, place it on one or all pages (+ date); stays vector.                                                                                                                                   | `@cantoo/pdf-lib` + `react-native-svg`                                          |
| PDF     | **Merge PDFs**               | Pick several PDFs, reorder/remove, merge into one.                                                                                                                                                       | `@cantoo/pdf-lib`                                                               |
| PDF     | **Split PDF**                | Page previews → Extract selected / Remove selected / Split every page (one `.zip`).                                                                                                                      | `@cantoo/pdf-lib` + `react-native-pdf-thumbnail`                                |
| PDF     | **PDF to images**            | Select pages → export as JPEG or PNG at Standard (1200px) or High (2400px) resolution.                                                                                                                   | `react-native-pdf-thumbnail` + `expo-image-manipulator`                         |
| PDF     | **Extract images from PDF**  | Pull the original embedded photos out at full quality (JPEGs byte-for-byte, others as PNG) → gallery or zip.                                                                                             | `@cantoo/pdf-lib` + built-in PNG encoder                                        |
| PDF     | **Rotate PDF**               | Tap pages or batch-rotate 90° / 180° with live rotated previews, then save.                                                                                                                              | `@cantoo/pdf-lib` + `react-native-pdf-thumbnail`                                |
| PDF     | **Images → PDF**             | Pick photos in order → A4 or fit-to-image, margin on/off → one PDF. Images normalised to JPEG, capped at ~300 dpi.                                                                                       | `@cantoo/pdf-lib` + `expo-image-manipulator`                                    |
| PDF     | **Lock / unlock PDF**        | Add an AES-256 password, or remove a known one (also clears owner-only print/copy restrictions). Other PDF tools ask for the password when needed.                                                       | `@cantoo/pdf-lib` + `expo-crypto`                                               |
| PDF     | **Organize PDF**             | Page previews → move, duplicate, or delete pages → save.                                                                                                                                                 | `@cantoo/pdf-lib` + `react-native-pdf-thumbnail`                                |
| PDF     | **Watermark & page numbers** | Text watermark (diagonal / center / bottom, 3 strengths) or page numbers (`1`, `1 of N`, `Page 1`); handles rotated pages.                                                                               | `@cantoo/pdf-lib`                                                               |
| PDF     | **Text to PDF**              | Type, paste, or import `.txt` → A4/Letter PDF with wrapping, page breaks, and page numbers.                                                                                                              | `@cantoo/pdf-lib`                                                               |
| PDF     | **Compress PDF**             | Strong / Balanced / Light. Re-encodes the JPEG photos inside the PDF; tells you when there's nothing to gain.                                                                                            | `@cantoo/pdf-lib` + `expo-image-manipulator`                                    |
| PDF     | **Fill PDF forms**           | Fill form fields and checkboxes, then flatten.                                                                                                                                                           | `@cantoo/pdf-lib`                                                               |
| PDF     | **PDF to text**              | Copy or export a PDF's text; scanned pages fall back to on-device OCR (Android).                                                                                                                         | Built-in text-layer parser + OCR module                                         |
| Image   | **Image to text**            | Photo, screenshot or camera → recognized text (English, or Hindi + English) → edit, copy, share, save `.txt`. Fully on-device. Android only.                                                             | Local Expo module (Google ML Kit, bundled models)                               |
| Image   | **Photo collage**            | 2–9 photos in grid layouts with spacing, rounded corners and background colour → JPEG.                                                                                                                   | `react-native-view-shot`                                                        |
| Image   | **Photo info & privacy**     | See a photo's hidden details (camera, date, GPS location) and remove them before sharing.                                                                                                                | Pure-TS EXIF reader + `expo-image-manipulator`                                  |
| Image   | **Crop & rotate**            | Rotate, mirror/flip, center-crop to 1:1 / 4:5 / 3:4 / 16:9 / 9:16 → save (removes location data).                                                                                                        | `expo-image-manipulator`                                                        |
| Image   | **Compress & convert**       | Resize, compress, or batch-convert images to JPEG, WebP, or PNG.                                                                                                                                         | `expo-image-manipulator`                                                        |
| Image   | **Image size presets**       | Passport/visa photo sizes, WhatsApp DP, HD, or an exact KB target (e.g. under 50 KB for forms).                                                                                                          | `expo-image-manipulator`                                                        |
| Audio   | **Voice recorder**           | Record with pause/resume and level meter; play, rename, share or delete recordings.                                                                                                                      | `expo-audio`                                                                    |
| Audio   | **Audio cutter**             | Trim audio (or a video's sound) with fade in/out → M4A / MP3 / original; ringtone preset. Android only.                                                                                                  | Local Expo module (bundled FFmpeg)                                              |
| Audio   | **Audio converter & merge**  | Convert to MP3 / M4A / WAV / OGG with bitrate and mono options (batch → zip); join 2–20 files with an optional crossfade. Android only.                                                                  | Local Expo module (bundled FFmpeg)                                              |
| Audio   | **Video to MP3**             | One-tap MP3 of a video's sound, also from the share sheet. Android only.                                                                                                                                 | Local Expo module (bundled FFmpeg)                                              |
| Audio   | **Extract audio**            | Pick a video from library or files → M4A (AAC lossless copy / transcode) or WAV → progress + cancel → share / save to folder.                                                                            | Local Expo module (`MediaExtractor`/`MediaMuxer`/`MediaCodec` + `AVFoundation`) |
| Audio   | **Compress audio**           | Pick an audio file → Voice (64k) / Balanced (128k) / High (192k) → share / save to folder.                                                                                                               | `react-native-compressor`                                                       |

**Platform & infrastructure**

- Feature-isolated architecture, enforced by ESLint (see [apps/mobile/AGENTS.md](apps/mobile/AGENTS.md)), plus `apps/mobile/modules/` for local Expo native modules.
- Home screen with category chips (`Utilities`, `PDF`, `Video`, `Image`, `Audio`, `All`), search, and a utility drawer.
- **Share to Everything** (Android): share links, videos, PDFs, images, or audio from other apps straight into the matching tool (`expo-sharing`).
- Custom app icon, Android adaptive icons, and splash screen.
- GitHub Actions CI running `lint`, `typecheck`, and `fmt:check` on PRs and pushes to `main`.
- Shared output flow for every tool: Share, plus **Save to folder** on Android.
- Light/dark theme following the system.
- Versioning from `package.json` → app version, Android `versionCode`, iOS `buildNumber`.
- Local APK build script → `apps/mobile/dist/everything-v<version>-<code>-<type>.apk`.

### Verification so far

| Check                                                         | Status                                                                             |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Typecheck, lint (incl. boundary rules), prettier, expo-doctor | ✅ passing                                                                         |
| Android release build — v0.1.1 (video only)                   | ✅ built                                                                           |
| Android release build — v0.2.0 (PDF tools)                    | ✅ built (`react-native-pdf-thumbnail` compiles on RN 0.88)                        |
| Android release build — v0.3.0 (sidebar + Extract audio)      | ✅ built & signed with release keystore (`dist/everything-v0.3.0-300-release.apk`) |
| Android release build — v0.4.0 (Cut clip + Download video)    | ✅ built & signed with release keystore (`dist/everything-v0.4.0-400-release.apk`) |
| iOS build                                                     | ❌ not possible locally yet (Xcode not installed)                                  |
| On-device testing of all tools                                | ⚠️ in progress                                                                     |

### Missing / next

**Must do before a real store release**

- [ ] Test every tool on a real Android phone (video, PDF, image, audio tools, and incoming share sheet).
- [x] Build v0.4.0 APK and confirm native modules (`react-native-pdf-thumbnail`, `modules/audio-extract`, `modules/video-trim`, `modules/yt-dlp`) compile.
- [x] Release Android signing keystore (local `.jks` wired via `plugins/withAndroidReleaseSigning.js`, kept out of git).
- [ ] Final bundle ID (`com.everythingapp.app` is a placeholder and can't change after store release).
- [x] Custom app icon and splash screen.
- [ ] iOS build (install Xcode, or use EAS cloud builds).

**Known limitations (v1)**

- Video compression and audio extraction stop if you leave the app — no background processing yet (needs an Android foreground service / iOS background task).
- PDF tools load the whole file into memory → files over ~150 MB show a warning and may fail on low-end phones.
- Split renders all page previews up front — slow to open 300+ page PDFs.
- Compress PDF only shrinks JPEG images; skips PNG-style/JBIG2/JPEG2000 images, CMYK images and masks. Text-only PDFs won't shrink.
- Merge and Compress don't prompt for passwords yet — unlock the PDF first with Lock / unlock PDF.
- Video to GIF is Android-only (uses the FFmpeg binary bundled for Download video).

**Planned tools**

- [x] Audio: extract audio from video (`M4A` / `WAV`), compress audio.
- [x] Image: compress / resize / convert (`JPEG` / `WebP` / `PNG`).
- [x] PDF: PDF → images, rotate pages.
- [x] PDF: password protect/unlock.
- [x] Video: trim & mute (`Cut clip`).
- [x] Video: convert to GIF.
- [x] "Compress anything" hub that routes a picked file to the right tool.
- More planned tools and ideas: see [ROADMAP.md](ROADMAP.md).

**Nice to have**

- [x] CI on PRs (lint + typecheck + prettier).
- [ ] Recent outputs / history screen.
- [x] Receive files via the system share sheet ("Share to Everything").

---

## Repo layout

This is a bun-workspaces monorepo:

- `apps/mobile`: the Expo app.
- `apps/web`: the website. Not started yet.
- `packages/`: shared code. Empty for now.

All commands below run from the repo root and forward to `apps/mobile`.

## Develop

```bash
bun install
bun start                 # dev server (also generates typed routes in .expo/types)
bun run android           # build + run a dev build on a connected device/emulator
bun run lint && bun run typecheck && bun run fmt:check
```

Run `bun start` once after cloning — typed routes are generated into `apps/mobile/.expo/types`, and `tsc` fails on new routes until they exist.

## Build an APK locally

```bash
bun run version:patch     # or version:minor for new tools
bun run build:apk         # release, arm64 → apps/mobile/dist/
adb install -r apps/mobile/dist/everything-v<version>-<code>-release.apk
```

See [apps/mobile/AGENTS.md](apps/mobile/AGENTS.md) for architecture rules, adding a feature, and versioning details.
