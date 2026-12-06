# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Least Count**: a web version of the Indian card game Least Count, with real-time multiplayer and bot opponents. The full spec (rules, host settings, UI, colors and fonts, and the phase-by-phase roadmap) is in `plan.md`. That file is gitignored, so it exists only locally; read it before starting a phase.

## Git workflow

- Each phase is built on its own branch created from `main`: `chore/scaffold` (Phase 0), `feat/engine-core`, `feat/bots`, `feat/design-system`, `feat/solo-table`, `feat/multiplayer`, `chore/polish-deploy`.
- **Claude may only check out and create branches.** Never run `git add`, `git commit`, or `git push`; the user does those.
- At the end of every phase, update this file (commands, architecture, status).

## Commands (run from the repo root; Node ≥ 20, npm workspaces)

| Task | Command |
|---|---|
| Install | `npm install` |
| Web and server together (web on :5173, server on :3001) | `npm run dev` |
| Build all workspaces | `npm run build` |
| Typecheck all workspaces | `npm run typecheck` |
| All tests (Vitest projects: `engine`, `server`) | `npm test` |
| One project | `npx vitest run --project engine` |
| One test by name | `npx vitest run -t "health check"` |
| Lint / format | `npm run lint` / `npm run format` (Markdown is excluded from Prettier) |

## Architecture

```
packages/engine   @least-count/engine: pure TS game engine (no dependencies)
apps/server       @least-count/server: Node HTTP + Socket.io, runs the engine on the server
apps/web          @least-count/web: Vite + React 19 + Tailwind v4 + Framer Motion (Phase 4)
```

- **The engine is the single source of truth for rules.** The server, single-player mode, and bots all call the same engine. Keep game logic out of `apps/*`.
- **The engine must stay pure and deterministic.** ESLint (`eslint.config.js`) blocks React, Socket.io, and Node imports, DOM and `process` globals, `Math.random`, and `Date.now` in `packages/engine/src`. Randomness comes from a seeded RNG stored in the game state, and time is passed in through actions.
- **The engine ships TypeScript source, not a build.** Its `exports` point at `src/index.ts`. Vite and tsx compile it directly, and the server build (`apps/server/tsup.config.ts`) bundles it in with `noExternal`.
- **The server is authoritative.** Clients only ever receive their own per-player view of the game, never other players' hands or the deck order. `createApp()` in `apps/server/src/app.ts` builds the server without starting it, so tests can listen on port 0.
- **TypeScript is strict** (`tsconfig.base.json`), including `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, and `verbatimModuleSyntax` (so use `import type` for types). Each workspace has its own `tsconfig.json` and is typechecked with `tsc` (no emit).
- **Tailwind v4** is configured in CSS, not in a `tailwind.config` file. Design tokens will go in an `@theme` block in `apps/web/src/index.css` (Phase 3).

## Status

- **Phase 0 (scaffold): done** on `chore/scaffold`, not yet committed. The engine exports only `ENGINE_VERSION`, the server only answers `GET /health`, and the web app is a placeholder page.
- **Next: Phase 1, `feat/engine-core`.**
