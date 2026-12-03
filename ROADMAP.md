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

## Next up 🛠

**PDF**

- Sign PDF — draw a signature once, place it on pages.
- Fill simple PDF forms (AcroForm text fields / checkboxes).
- Extract text from PDF (text layer) → `.txt` / copy.
- Lazy page thumbnails for 300+ page PDFs (render on scroll).

**Image**

- Remove photo metadata in bulk (EXIF / GPS) without re-compressing much.
- Images → collage / grid.
- Scan document: camera → auto-crop → PDF.

**Video & audio**

- Mute / change speed of a video.
- Trim audio (MP3 / M4A).
- Video → MP3 shortcut from the share sheet.
- Merge videos (same codec, no re-encode).

**Utility (new "Quick" category)**

- QR code: generate from text/link, scan with camera.
- File checksum (SHA-256 / MD5) to verify downloads.
- Unzip / zip files.

## Platform 💡

- Background processing (Android foreground service) so long jobs survive leaving the app.
- Recent outputs / history screen.
- Batch mode for image and PDF compress.
- iOS build (needs Xcode or EAS).
- On-device OCR (ML Kit) for scanned PDFs.
- Final bundle ID before a store release.

## How features get built

Each tool is an isolated folder in `src/features/<id>/` (see [AGENTS.md](AGENTS.md)), so tools can
be developed in parallel on separate branches. The only shared touch points are one line in
`src/features/registry.ts` and, for share-sheet support, `TOOL_IDS_BY_KIND` in `src/app/_layout.tsx`.
