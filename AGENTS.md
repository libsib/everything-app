# Everything — monorepo

The repo is a set of bun workspaces:

```
apps/
  mobile/     Expo / React Native app (Android first). Rules: apps/mobile/AGENTS.md
  web/        Website: Vite + React + TanStack Router SPA (landing, tool list from @everything/catalog, privacy). See apps/web/README.md
packages/     Shared pure-TypeScript packages for mobile + web: shared, catalog, crypto, calc, pdf, media, qr, zip, docs. Rules + table: packages/README.md
```

- Run `bun install` once at the root. It uses the hoisted linker (`bunfig.toml`), which Expo and Metro need.
- From the root:
  - `bun run lint` and `bun run typecheck` cover `apps/mobile`, `apps/web` and every package.
  - `bun run test` runs the package tests (and the web icon-map check).
  - `bun run web` starts the website dev server; `bun run build:web` builds it.
  - `bun run build:apk` and `bun run version:minor` forward to `apps/mobile`.
  - Prettier runs over the whole repo.
- Shared logic belongs in `packages/`, not in an app. It must be pure TypeScript: no React, React Native or Expo.
- Work on a specific app inside its folder. Read that app's `AGENTS.md` first.
