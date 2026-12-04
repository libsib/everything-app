# packages

Shared code for `apps/mobile` and `apps/web`, as bun workspaces.

| Package              | What                                                                        |
| -------------------- | --------------------------------------------------------------------------- |
| `@everything/shared` | Bytes, base64, UTF-8, size/time formatting.                                 |
| `@everything/crypto` | EVRYENC v1 file/text encryption (see [crypto/FORMAT.md](crypto/FORMAT.md)). |

## Rules

- **Pure TypeScript only.** No React, React Native, Expo, DOM-only APIs, or app aliases (`@/…`); the root ESLint config enforces the imports. Anything platform-specific (file IO, randomness, native speed-ups) is injected by the app. For example, `@everything/crypto` takes a `random` function and an optional `ScryptFn`.
- **Source is shipped as is:** `main`/`types`/`exports` point at `src/index.ts`, and Metro and the web bundler compile it. There is no build step.
- **Every package has `typecheck` and `test` scripts.** Tests are plain bun scripts in `test/*.check.ts` that exit non-zero on failure. From the root, `bun run typecheck` and `bun run test` cover all packages.
- **Apps depend on packages as `"@everything/<name>": "workspace:*"`.**

## Adding a package

1. Copy `packages/shared` (its `package.json`, `tsconfig.json`, `src/index.ts` and `test/`), then rename it.
2. Run `bun install` at the root to link it.
3. Add it as a `workspace:*` dependency of the app that uses it.
