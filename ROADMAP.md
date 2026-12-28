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

## v0.8.0 (shipped)

| Status | Tool                              | Category  | Notes                                                                                             |
| ------ | --------------------------------- | --------- | ------------------------------------------------------------------------------------------------- |
| ✅     | **Image to text (OCR)**           | Image     | On-device ML Kit, English + Hindi (Devanagari), editable result, copy/share/.txt.                 |
| ✅     | **Voice recorder**                | Audio     | Record with pause/resume, live level meter, quality presets; play, rename, share your recordings. |
| ✅     | **Audio cutter / ringtone maker** | Audio     | Trim any audio with start/end handles, fade in/out, export M4A/MP3 — FFmpeg on-device.            |
| ✅     | **Merge videos**                  | Video     | Join several clips into one video in your chosen order.                                           |
| ✅     | **Photo collage**                 | Image     | 2–9 photos into grid layouts with spacing, corner radius and background colour → JPEG.            |
| ✅     | **Photo info & privacy**          | Image     | See a photo's hidden details (camera, date, location) and remove them before sharing.             |
| ✅     | **Currency converter**            | Utilities | 30+ currencies from European Central Bank daily rates; last rates cached for offline use.         |

## v0.13.0 — documents, compare text (shipped)

Open and convert everyday documents on the device. Book and web HTML is read only for its structure and drawn as plain blocks, so a file's scripts never run and nothing loads from the internet.

| Status | Item                                                                                                                                                     | What                                                                                                                                 |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| ✅     | **PDF viewer**                                                                                                                                           | Scroll, zoom, jump to page, search (web), remembers the last page.                                                                   |
| ✅     | **Ebook reader**                                                                                                                                         | EPUB and CBZ comics: chapters, font size, light/dark/sepia, remembers where you stopped.                                             |
| ✅     | **Document viewer**                                                                                                                                      | Word (.docx), Markdown, HTML and text files.                                                                                         |
| ✅     | **Spreadsheet viewer**                                                                                                                                   | xlsx, xls, ods, csv: sheet tabs, grid with row and column labels.                                                                    |
| ✅     | **Excel to PDF**                                                                                                                                         | Sheets as tables; wide sheets continue by columns; header row repeated on each page.                                                 |
| ✅     | **Word / EPUB / Markdown to PDF**                                                                                                                        | Real, selectable text; EPUB chapters become bookmarks. Latin text only (standard PDF fonts).                                         |
| ✅     | **Comic to PDF**                                                                                                                                         | CBZ → one page per image.                                                                                                            |
| ✅     | **Open with Everything**                                                                                                                                 | Android: open PDF, EPUB, Word, Excel, CSV, Markdown and CBZ files from other apps; recent files list.                                |
| ✅     | **Compare text** ([#62](https://github.com/libsib/everything-app/pull/62))                                                                               | Two texts side by side: same or different, line diff with changed words highlighted.                                                 |
| ✅     | **Business PDF, image & audio tools** ([#54](https://github.com/libsib/everything-app/pull/54), [#55](https://github.com/libsib/everything-app/pull/55)) | Edit PDF, compress / resize image, volume booster; better PDF compression ([#61](https://github.com/libsib/everything-app/pull/61)). |

## v0.12.0 — monorepo, shared packages, website (shipped)

| Status | Item                                                                                                                                  | What                                                                                                                                                                                     |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ✅     | **Monorepo**                                                                                                                          | bun workspaces: `apps/mobile`, `apps/web`, `packages/*`.                                                                                                                                 |
| ✅     | **Shared packages** ([#38](https://github.com/libsib/everything-app/pull/38)–[#43](https://github.com/libsib/everything-app/pull/43)) | `shared`, `catalog`, `crypto`, `calc`, `pdf`, `media`, `qr`, `zip`: all platform-independent logic, used by both app and website.                                                        |
| ✅     | **Website** ([#44](https://github.com/libsib/everything-app/pull/44)–[#52](https://github.com/libsib/everything-app/pull/52))         | Landing, tool list, and 41 tools running in the browser (PDF via pdf-lib/pdf.js, video/audio via self-hosted ffmpeg.wasm). Still app-only: image to text, scan document, download video. |

## v0.11.0 — quick wins (shipped)

Small tools built on engines the app already ships.

| Status | Tool                                                                                  | Category  | What                                                                                    | Approach                                  |
| ------ | ------------------------------------------------------------------------------------- | --------- | --------------------------------------------------------------------------------------- | ----------------------------------------- |
| ✅     | **Calculators** ([#35](https://github.com/libsib/everything-app/pull/35))             | Utilities | EMI / loan, GST, percentage, age and bill-split calculators — offline.                  | Pure TS.                                  |
| ✅     | **Audio converter & merge** ([#34](https://github.com/libsib/everything-app/pull/34)) | Audio     | Convert MP3 / M4A / WAV / OGG with a bitrate choice; join several audio files into one. | FFmpeg module.                            |
| ✅     | **Crop & rotate video** ([#36](https://github.com/libsib/everything-app/pull/36))     | Video     | Fit to 9:16 / 1:1 / 4:5 / 16:9 (crop or pad), rotate or flip a clip.                    | FFmpeg module.                            |
| ✅     | **Extract images from PDF** ([#37](https://github.com/libsib/everything-app/pull/37)) | PDF       | Pull the original embedded photos out of a PDF at full quality → gallery / zip.         | `@cantoo/pdf-lib` object walk (JPEG/PNG). |

## v0.10.0 — encryption (shipped)

| Status | Tool                                                                                                                                     | Category  | What                                                                                                                                                     |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ✅     | **Encrypt / decrypt** ([#32](https://github.com/libsib/everything-app/pull/32), [#33](https://github.com/libsib/everything-app/pull/33)) | Utilities | Any file or text, password (scrypt) or downloadable key file; AES-256-GCM / ChaCha20 / XChaCha20; chunked, tamper-proof format; native speed on Android. |

## v0.9.0 — tools shipped, platform work pending

Theme: make the 33 tools feel like one app — jobs that survive leaving the app, a history of
what you made, batch work — plus a few high-demand tools. Effort: S ≈ a day, M ≈ 2–3 days, L ≈ a week.

### Platform

Not started.

| Item                           | What                                                                                                                                                      | Approach                                                                                                                                                                   | Effort | Risk                                                                           |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------ |
| **Background jobs**            | Long jobs (compress video, merge, GIF, audio cut, download) keep running when you switch apps or lock the phone, with a progress notification and cancel. | Android foreground service (`dataSync`/`mediaProcessing` type) in a local module that hosts the existing engines; notification via the service, results posted back to JS. | L      | High — Android 14+ foreground-service rules, process death while JS is paused. |
| **History**                    | "Recent" screen: everything you created (name, tool, size, date) → open, share, save, delete; auto-clean after N days or N MB.                            | Core `output` writes a small index (JSON in documents dir) on every `writeOutput`/`copyToOutput`; outputs move from cache to a managed folder.                             | M      | Medium — touches the shared output path every tool uses.                       |
| **Batch compress**             | Compress many images / PDFs in one go, with a single zip or per-file results.                                                                             | Extend Compress image & Compress PDF to multi-select with a queue + per-item status.                                                                                       | M      | Low.                                                                           |
| **Home: favourites & recents** | Pin tools to the top; "recently used" row.                                                                                                                | Small persisted prefs file; home reads it.                                                                                                                                 | S      | Low.                                                                           |
| **Settings**                   | Default output folder, theme override (light/dark/system), clear history, about/licences.                                                                 | New settings screen in the drawer.                                                                                                                                         | S      | Low.                                                                           |

### Tools

All planned tools shipped in v0.9.0; Searchable PDF parked.

| Tool                                                                                  | Category  | What                                                                                 | Approach                                                                                                   | Effort |
| ------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ------ |
| ~~Searchable PDF~~ — **not required for now**                                         | PDF       | ~~Make scanned PDFs searchable/copyable by adding an invisible OCR text layer.~~     | Parked.                                                                                                    | —      |
| ✅ **PDF to text** ([#31](https://github.com/libsib/everything-app/pull/31))          | PDF       | Copy or export the text of a PDF (text layer, falls back to OCR for scans).          | Text layer extraction needs a parser (pdf.js is heavy) — evaluate a native PdfRenderer/PDFium route first. | M      |
| ✅ **Fill & sign forms** ([#28](https://github.com/libsib/everything-app/pull/28))    | PDF       | Fill AcroForm text fields / checkboxes, then flatten.                                | pdf-lib `getForm()`; auto-generated form UI from fields.                                                   | M      |
| ✅ **Video speed & mute** ([#30](https://github.com/libsib/everything-app/pull/30))   | Video     | 0.25×–4× speed, remove audio, reverse (short clips).                                 | FFmpeg module (`setpts`/`atempo`), already in the app.                                                     | S      |
| ✅ **Video to MP3** ([#26](https://github.com/libsib/everything-app/pull/26))         | Audio     | One-tap "save the sound" from a video, also from the share sheet.                    | FFmpeg module (`-vn -c:a libmp3lame`).                                                                     | S      |
| ✅ **Image resize presets** ([#27](https://github.com/libsib/everything-app/pull/27)) | Image     | Passport / visa photo sizes, WhatsApp DP, exact KB target ("under 50 KB" for forms). | expo-image-manipulator + binary search on quality for KB targets.                                          | S      |
| ✅ **Compress to size** ([#29](https://github.com/libsib/everything-app/pull/29))     | Utilities | "Make this file under X MB" for video / PDF / image — picks settings automatically.  | Wraps existing compressors with a target-size loop.                                                        | M      |
| ✅ **Barcode / QR history** ([#25](https://github.com/libsib/everything-app/pull/25)) | Utilities | Keep scanned codes, search, re-copy.                                                 | Local JSON store in the QR tool.                                                                           | S      |

### Later 💡

- iOS build (Xcode or EAS) and iOS versions of the Android-only tools (OCR via Apple Vision, FFmpeg tools via AVFoundation).
- Lazy page thumbnails for 300+ page PDFs (render on scroll).
- Share-sheet "quick actions" (e.g. share a PDF → "Compress" without opening a chooser).
- Final bundle ID before a store release; Play Store listing.
- Tablet layout.

## How features get built

Each tool is an isolated folder in `src/features/<id>/` (see [AGENTS.md](AGENTS.md)), so tools can
be developed in parallel on separate branches. The only shared touch points are one line in
`src/features/registry.ts` and, for share-sheet support, `TOOL_IDS_BY_KIND` in `src/app/_layout.tsx`.
