# Roadmap

Everything is a privacy-first toolbox: every tool runs **on the phone**, no uploads, no accounts.
This file tracks what's coming. [README.md](README.md) tracks what's shipped.

Legend: ✅ shipped · 🔀 PR open · 🛠 next up · 💡 idea

## v0.6.0 — shipped

| Status | Tool / change                                                                        | Notes                                                                                                              |
| ------ | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| ✅     | **Lock / unlock PDF**                                                                | AES-256 password, remove a known password, strip owner-only restrictions. Other PDF tools prompt for the password. |
| ✅     | **Compress anything**                                                                | Pick any file → opens the right compressor (video / PDF / image / audio). New "Quick" section on home.             |
| ✅     | **Split → .zip**                                                                     | "Split every page" returns one `.zip` instead of a share button per page.                                          |
| ✅     | **Video to GIF** (Android)                                                           | Start / length / size / fps, palette-optimised GIF via the bundled FFmpeg.                                         |
| ✅     | **Organize PDF** — [#6](https://github.com/libsib/everything-app/pull/6)             | Reorder, duplicate, delete pages.                                                                                  |
| ✅     | **Watermark & page numbers** — [#7](https://github.com/libsib/everything-app/pull/7) | Text watermark (diagonal/center/bottom) or page numbers.                                                           |
| ✅     | **Grab video frame** — [#8](https://github.com/libsib/everything-app/pull/8)         | Full-res still from any moment of a video.                                                                         |
| ✅     | **Crop & rotate image** — [#9](https://github.com/libsib/everything-app/pull/9)      | Rotate, flip, aspect-ratio crop presets. Strips location data.                                                     |
| ✅     | **Text to PDF** — [#10](https://github.com/libsib/everything-app/pull/10)            | Type, paste or import `.txt` → paginated PDF.                                                                      |

## v0.7.0 — everyday utilities (shipped)

| Status | Tool                        | Category  | Notes                                                                                                        |
| ------ | --------------------------- | --------- | ------------------------------------------------------------------------------------------------------------ |
| ✅     | **QR code** — scan & create | Utilities | Camera scanner (QR + common barcodes) with open/copy/share; generator for text, links, Wi-Fi, contact → PNG. |
| ✅     | **Scan document**           | PDF       | Camera document scanner with auto edge detection & crop (ML Kit on Android) → multi-page PDF or images.      |
| ✅     | **Sign PDF**                | PDF       | Draw your signature, place it on any page, resize/move, save. Signature stays vector.                        |
| ✅     | **Zip & unzip**             | Utilities | Pack several files into a .zip; open a .zip to preview, extract and share files.                             |
| ✅     | **Unit converter**          | Utilities | Length, weight, temperature, area, volume, speed, data size, time — offline.                                 |
| ✅     | **Text tools**              | Utilities | Word/char counter, case converter, Base64/URL encode, SHA-256/MD5 of text or any file, password generator.   |

## v0.8.0 (in progress)

| Status | Tool                              | Category  | Notes                                                                                             |
| ------ | --------------------------------- | --------- | ------------------------------------------------------------------------------------------------- |
| ✅     | **Image to text (OCR)**           | Image     | On-device ML Kit, English + Hindi (Devanagari), editable result, copy/share/.txt.                 |
| 🔀     | **Voice recorder**                | Audio     | Record with pause/resume, live level meter, quality presets; play, rename, share your recordings. |
| 🔀     | **Audio cutter / ringtone maker** | Audio     | Trim any audio with start/end handles, fade in/out, export M4A/MP3 — FFmpeg on-device.            |
| 🔀     | **Merge videos**                  | Video     | Join several clips into one video in your chosen order.                                           |
| 🔀     | **Photo collage**                 | Image     | 2–9 photos into grid layouts with spacing, corner radius and background colour → JPEG.            |
| 🔀     | **Photo info & privacy**          | Image     | See a photo's hidden details (camera, date, location) and remove them before sharing.             |
| 🔀     | **Currency converter**            | Utilities | 30+ currencies from European Central Bank daily rates; last rates cached for offline use.         |

## Next up 🛠

**PDF**

- Fill simple PDF forms (AcroForm text fields / checkboxes).
- Extract text from PDF (text layer) → `.txt` / copy.
- Lazy page thumbnails for 300+ page PDFs (render on scroll).

**Image**

**Video & audio**

- Mute / change speed of a video.
- Video → MP3 shortcut from the share sheet.

**Utilities**

- Compress / resize images in bulk (batch).

## Platform 💡

- Background processing (Android foreground service) so long jobs survive leaving the app.
- Recent outputs / history screen.
- Batch mode for image and PDF compress.
- iOS build (needs Xcode or EAS).
- Searchable scanned PDFs (OCR text layer) — builds on Image to text.
- Final bundle ID before a store release.

## How features get built

Each tool is an isolated folder in `src/features/<id>/` (see [AGENTS.md](AGENTS.md)), so tools can
be developed in parallel on separate branches. The only shared touch points are one line in
`src/features/registry.ts` and, for share-sheet support, `TOOL_IDS_BY_KIND` in `src/app/_layout.tsx`.
