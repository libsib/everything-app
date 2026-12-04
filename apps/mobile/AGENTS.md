This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Project architecture — feature isolation

The app is a collection of independent tools (video, audio, PDF, …). **One feature must never break another.**

```
src/
  app/                    # Expo Router routes ONLY — thin files that re-export a feature screen
    _layout.tsx
    index.tsx             # home: renders tiles from the registry
    tools/<feature>.tsx   # `export { Screen as default } from '@/features/<feature>'`
  core/                   # shared, feature-agnostic building blocks
    ui/                   # Button, Card, Screen, Text, ProgressBar, theme
    media/                # pick / save / share / file helpers
    utils/                # React-side helpers (useTask); pure helpers are in packages/shared
    types/tool.ts         # ToolManifest
  features/
    registry.ts           # the ONLY file that imports every feature (manifests)
    <feature>/
      index.ts            # public API: `manifest` + `Screen`
      manifest.ts
      screens/ components/ hooks/ lib/
      lib/engine.ts       # the only file touching that feature's native library
modules/                  # (future) local Expo native modules, one per engine
```

Rules (enforced by ESLint in `eslint.config.js`):

- A feature may import from `@/core/*` and from itself — **never from another feature**.
- `core/` must never import from `features/` or `app/`.
- Outside a feature, import only its index (`@/features/video-compress`), never deep paths.
- Need something in two features? Move it into `core/`.

### Adding a feature

1. Add the tool's entry (id, title, description, category, icon, keywords, platforms) to `packages/catalog/src/tools.ts`, in the position it should appear in the app.
2. Create `src/features/<name>/` with `manifest.ts` (`{ ...getTool('<name>'), href: '/tools/<name>' }`), `index.ts`, `screens/`.
3. Add a route: `src/app/tools/<name>.tsx`.
4. Add its manifest to `src/features/registry.ts`, in the same order as the catalog.
5. Run `bun run lint && bun run typecheck && bun run test && bun run fmt:check` from the repo root.

## Versioning & local builds

- **`package.json` `version` is the single source of truth.** `app.config.js` derives:
  - `expo.version` = `x.y.z`
  - `android.versionCode` / `ios.buildNumber` = `x*10000 + y*100 + z` (each part must stay 0–99)
- Don't put `version` in `app.json`.
- Bump before every build you hand out (Android refuses to install a lower or equal `versionCode` over an existing install):
  - `bun run version:patch` — fixes (0.1.0 → 0.1.1)
  - `bun run version:minor` — new feature/tool (0.1.1 → 0.2.0)
  - `bun run version:major` — breaking/1.0
- Check what Expo sees: `bunx expo config --type public | grep -i version`

Local APK (no EAS):

```bash
bun run build:apk                       # release, arm64 → dist/everything-v<ver>-<code>-release.apk
./scripts/local-apk-build.sh debug      # debug (needs `bun start` running)
ARCH=all ./scripts/local-apk-build.sh   # all CPU architectures
adb install -r dist/<apk>
```

Release APKs are currently signed with the **debug keystore** (Expo default) — fine for sideloading, not for the Play Store.
