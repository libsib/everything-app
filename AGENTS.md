# Everything — monorepo

The repo is a set of bun workspaces:

```
apps/
  mobile/     Expo / React Native app (Android first). Rules: apps/mobile/AGENTS.md
  web/        Website. Placeholder, no code yet.
packages/     Shared TypeScript for mobile + web. Empty for now.
```

- Run `bun install` once at the root. It uses the hoisted linker (`bunfig.toml`), which Expo and Metro need.
- From the root, `bun run lint | typecheck | fmt:check | build:apk | version:minor` forward to `apps/mobile`. Prettier runs over the whole repo.
- Work on a specific app inside its folder. Read that app's `AGENTS.md` first.
