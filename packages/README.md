# packages

Shared code for `apps/mobile` and `apps/web`, as bun workspaces.

| Package               | What                                                                                                                                      | Subpath exports                                                                                                                                                                                                                                                        |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@everything/shared`  | Bytes, base64, UTF-8, size/time formatting.                                                                                               | —                                                                                                                                                                                                                                                                      |
| `@everything/catalog` | The tool list (id, title, description, category, icon, keywords, platforms) and categories — the source of truth for the app and website. | —                                                                                                                                                                                                                                                                      |
| `@everything/crypto`  | EVRYENC v1 file/text encryption (see [crypto/FORMAT.md](crypto/FORMAT.md)).                                                               | —                                                                                                                                                                                                                                                                      |
| `@everything/calc`    | EMI, GST, percentage, age, split bill.                                                                                                    | `/units`, `/currency`, `/text` (case, counts, encode, hashes, password generator)                                                                                                                                                                                      |
| `@everything/pdf`     | pdf-lib (owned here), load/lock/encrypt from bytes, merge, split, rotate, organize, forms, compress planning.                             | `/stamp`, `/sign`, `/edit` (annotations, real redaction), `/text-to-pdf`, `/images-to-pdf`, `/images` (extract), `/text`; pdf-lib-free: `/placement`, `/edit/annotations`, `/compress/presets`, `/images/naming`, `/page-images`, `/sign/placement`, `/sign/signature` |
| `@everything/media`   | FFmpeg argument builders (also run by ffmpeg.wasm on the web), media presets, image layout and EXIF maths.                                | `/ffmpeg/*`, `/audio/*`, `/video/*`, `/image/*`, `/compress-target`                                                                                                                                                                                                    |
| `@everything/qr`      | QR payload build/parse (Wi-Fi, contact, URL…), QR matrix, scan-history logic.                                                             | —                                                                                                                                                                                                                                                                      |
| `@everything/zip`     | Zip create/read on fflate with Zip Slip and zip-bomb protection.                                                                          | —                                                                                                                                                                                                                                                                      |

What stays in `apps/mobile`: anything that touches the device. That covers file IO (expo-file-system), the native modules in `apps/mobile/modules`, the camera and media library, expo-crypto randomness and UI. Each feature's `lib/engine.ts` wires its package logic to the device.

## Rules

- **Pure TypeScript only.** No React, React Native, Expo, DOM-only APIs, or app aliases (`@/…`); the root ESLint config enforces the imports. Anything platform-specific (file IO, randomness, native speed-ups) is injected by the app. For example, `@everything/crypto` takes a `random` function and an optional `ScryptFn`.
- **Source is shipped as is:** `main`/`types`/`exports` point at `src/index.ts`, and Metro and the web bundler compile it. There is no build step.
- **Every package has `typecheck` and `test` scripts.** Tests are plain bun scripts in `test/*.check.ts` that exit non-zero on failure. From the root, `bun run typecheck` and `bun run test` cover all packages.
- **Apps depend on packages as `"@everything/<name>": "workspace:*"`.**

## Adding a package

1. Copy `packages/shared` (its `package.json`, `tsconfig.json`, `src/index.ts` and `test/`), then rename it.
2. Run `bun install` at the root to link it.
3. Add it as a `workspace:*` dependency of the app that uses it.
