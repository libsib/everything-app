# Everything — Roadmap & Active Work Plan

> Living tracker for upcoming features, requirements, architecture decisions, and live status so any agent or contributor can pick up work without losing context.

## Current Target: **v0.4.0** — Clip Cutter & `yt-dlp` Downloader

| Workstream                              | Status | Target | Notes                                                         |
| --------------------------------------- | ------ | ------ | ------------------------------------------------------------- |
| 0. Shared groundwork (`expo-video`)     | `todo` | v0.4.0 | Install `expo-video`, shared video/gallery picker helpers     |
| 1. Clip Cutter / Video Trimmer          | `todo` | v0.4.0 | `modules/video-trim` (Media3 Transformer + AVFoundation)      |
| 2. `yt-dlp` Video Downloader (Android)  | `todo` | v0.4.0 | `modules/yt-dlp` (`youtubedl-android` + FFmpeg + self-update) |
| 3. Registry, README & Release (`0.4.0`) | `todo` | v0.4.0 | Checks, signed APK build, GitHub Release `v0.4.0`             |

---

## 0. Shared groundwork — `todo`

- [ ] Install `expo-video` via `bunx expo install expo-video` (SDK 58 compatible; check `app.json` plugin if required)
- [ ] Review `core/media`:
  - [ ] Reuse `pickVideo` (Gallery) and `pickVideoFile` (Files) + `reserveOutputPath`
  - [ ] Support saving downloaded/trimmed videos via `saveVideoToGallery` and `OutputCard` (Share + Android Save to folder)
  - [ ] Add `MIME` constants (`video/mp4`, `audio/mp4`) where shared

---

## 1. Clip Cutter / Timeline Video Trimmer (`video-trim`) — `todo`

**Category:** `video` · **Route:** `/tools/video-trim` · **Module:** `modules/video-trim`

### Requirements

- [ ] **Pick video:** Choose from library (`pickVideo`) or browse video file (`pickVideoFile`).
- [ ] **Video preview:** Playback inside screen using `expo-video` (`useVideoPlayer` + `VideoView`), synced with timeline position and optional loop inside `[startMs, endMs]`.
- [ ] **Timeline scrubber:**
  - [ ] Generate evenly spaced frame thumbnails along the video duration for the timeline strip.
  - [ ] Draggable start and end trim handles (`PanResponder`) + playhead indicator.
  - [ ] Fine-tune nudge buttons (e.g. `-0.5s` / `+0.5s` on start and end) for precision on small phone screens.
  - [ ] Live display of `Start`, `End`, and `Selected duration` (enforce minimum clip length, e.g. `>= 500ms`).
- [ ] **Native trim engine (`modules/video-trim`):**
  - [ ] **Android:** Jetpack Media3 Transformer (`androidx.media3:media3-transformer`, `media3-effect`, `media3-common`) using `ClippingConfiguration` for frame-accurate clipping + `MediaMetadataRetriever` for timeline thumbnails.
  - [ ] **iOS:** `AVAssetExportSession` (`timeRange`) + `AVAssetImageGenerator` for timeline thumbnails.
  - [ ] Progress events (`onProgress`) + cancellation (`cancel(jobId)`).
  - [ ] Optional audio toggle (`includeAudio: boolean` / mute clip option).
- [ ] **Output & UX:**
  - [ ] Keep-awake (`expo-keep-awake`) during export.
  - [ ] Result card with Share, Android Save to folder (`OutputCard`), and Save to Gallery (`saveVideoToGallery`).
  - [ ] Clean up temporary thumbnail & discarded output files on reset/unmount.

### Architecture & Constraints

- Keep `modules/video-trim` as the only native code; expose a single `src/features/video-trim/lib/engine.ts` wrapper using `requireOptionalNativeModule` (never crash at startup on older dev builds).
- Use React Native's built-in `PanResponder` for trim handles unless gesture complexity requires adding `react-native-gesture-handler`.

---

## 2. `yt-dlp` Video Downloader (`video-download`) — `todo`

**Category:** `video` · **Route:** `/tools/video-download` · **Module:** `modules/yt-dlp`

### Requirements

- [ ] **URL input:**
  - [ ] Text input + Paste from clipboard helper (`expo-clipboard` or RN `Clipboard` — check SDK 58 recommended API) + Clear button.
  - [ ] Support YouTube links (`youtube.com`, `youtu.be`, Shorts) and other `yt-dlp`-supported URLs.
- [ ] **Metadata & format selection:**
  - [ ] Fetch video info (`getInfo`): title, channel/uploader, thumbnail, duration, and available quality options.
  - [ ] Clean presets for users: **Best (up to 1080p)**, **720p**, **480p**, and **Audio only (M4A)** (using FFmpeg merge when video+audio streams are separate).
- [ ] **Download & progress:**
  - [ ] Stream real-time progress %, download speed / ETA, and **Cancel** (`destroyProcessById`).
  - [ ] Keep-awake during download/merge.
  - [ ] Write into app cache outputs folder (`reserveOutputPath`), then offer **Share**, **Save to folder** (Android), and **Save to gallery** (for video).
- [ ] **In-app `yt-dlp` updater:**
  - [ ] "Update yt-dlp" button/action calling `YoutubeDL.getInstance().updateYoutubeDL(context, UpdateChannel.STABLE)` so users can fix YouTube extractor breakages without waiting for an app update.
- [ ] **Native module (`modules/yt-dlp`):**
  - [ ] **Android:** `io.github.junkfood02.youtubedl-android:library` + `:ffmpeg` (`0.18.x`).
  - [ ] Initialize `YoutubeDL` + `FFmpeg` safely (lazy/guarded on first use or `Application` lifecycle) with clear error reporting.
  - [ ] Config plugin (`plugins/withYoutubeDl.js` or inside module plugin) setting `android:extractNativeLibs="true"` in `AndroidManifest.xml` (required by `youtubedl-android` to extract Python/FFmpeg `.so` binaries).
  - [ ] **iOS:** Gracefully report unsupported on iOS (since `youtubedl-android` / embedded Python+FFmpeg is Android-only).

### Architecture & Tradeoffs (Read Before Implementing)

- **APK size impact:** Bundling Python + FFmpeg inside `youtubedl-android` increases the `arm64-v8a` APK size substantially (typically **+30–50 MB**, bringing the APK from ~35 MB to ~70–85 MB).
- **Distribution policy:** Google Play Store prohibits YouTube downloaders; this feature targets direct sideloading / GitHub Releases. (If a Play Store build is ever needed later, keep `video-download` behind a build-time flag or separate flavor.)
- **Isolation:** Always use `requireOptionalNativeModule('YoutubeDl')` so older dev builds or iOS never crash on import.

---

## 3. Verification & Release (`v0.4.0`) — `todo`

- [ ] `bun run lint && bun run typecheck && bun run fmt:check`
- [ ] Update `README.md` with new tools and screenshots
- [ ] Bump version to `0.4.0` (`bun run version:minor`)
- [ ] Build signed release APK (`bun run build:apk`) and verify signature (`apksigner`)
- [ ] Test **Clip Cutter** and **yt-dlp Downloader** on a physical Android device
- [ ] Push to `main` and publish GitHub Release `v0.4.0`

---

## Completed Milestones

- **v0.3.0** (`a1a1682`) — Slide-out sections sidebar (`Sidebar.tsx`), **Extract audio** (`modules/audio-extract`), local release keystore + `withAndroidReleaseSigning` plugin, GitHub Release `v0.3.0`.
- **v0.2.0** (`c958a87`) — **Merge PDFs**, **Split PDF**, **Images → PDF**, **Compress PDF**, category-grouped home screen.
- **v0.1.x** (`490f251`) — **Compress video**, feature-isolated architecture, local APK build script.
