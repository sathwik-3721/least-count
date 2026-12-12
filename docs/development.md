# Development

## Setup

You need **Node 20 or later** (CI and Render use Node 22, from `.nvmrc`).

```sh
npm install
npm run dev     # web on http://localhost:5173, game server on :3001
```

Open http://localhost:5173. Vite proxies Socket.io and `/health` to the server, so the browser always talks to its own origin.

To try it on a phone on your network:

```sh
npm run dev -w @least-count/web -- --host
```

Only port 5173 needs to be reachable.

## Commands

Run these from the repo root.

| Task | Command |
|---|---|
| Web and server together | `npm run dev` |
| All tests (Vitest projects `engine`, `protocol`, `server`, `web`) | `npm test` |
| One project | `npx vitest run --project engine` |
| One test by name | `npx vitest run -t "health check"` |
| Typecheck every workspace | `npm run typecheck` |
| Lint / format | `npm run lint` / `npm run format` (`npm run format:check` in CI) |
| Build every workspace | `npm run build` |
| Production build, locally (one server, on :3002) | `npm run build -w @least-count/web -w @least-count/server`, then `PORT=3002 npm start -w @least-count/server` |
| Bot simulation (random tables and a win-rate table, ~1 min) | `npm run sim -w @least-count/engine [matches]` |
| Networked smoke test: 3 players and a bot play a full match (~3 min) | With `npm run dev` running: `npm run smoke -w @least-count/server [url]` |
| Design-system preview | `npm run dev`, then http://localhost:5173/#/preview |

## Testing

Tests sit next to the code.

- **Engine:**
  - Per-rule tests build exact mid-round states with `scenario()` from `testing.ts`, for example `scenario({ hands: { a: ['4S', 'KH'], b: ['JK'] } })`.
  - `invariants.test.ts` plays random legal moves, and `simulation.test.ts` plays 150 bot-only tables. After every action, both check that no card is lost or duplicated, the score history agrees with every score, and a seed replays identically.
- **Server:** `Room.test.ts` drives rooms with Vitest fake timers, because the clock and randomness are injected. `static.test.ts` covers static serving and its cache headers.
- **Web:**
  - Components render to static HTML with `react-dom/server` (there's no jsdom).
  - `render.test.tsx` plays a whole match and renders every table component at sampled steps, so a render crash in any phase fails the build.
  - `contrast.test.ts` checks every color pairing against WCAG AA.

**If you change bot logic,** rerun `npm run sim -w @least-count/engine` and check the win-rate table still ranks Hard > Medium > Easy.

## Code conventions

- **TypeScript is strict,** including `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and `verbatimModuleSyntax` (use `import type` for types).
- **Game logic stays in the engine.** The engine and protocol must stay pure: ESLint blocks React, Socket.io and Node imports, DOM globals, `Math.random` and `Date.now` there.
- **The engine ships TypeScript source,** not a build. Vite and tsx compile it directly, and the server build bundles it.
- **Never send `GameState` to a client.** Use `getPlayerView`.
- **Prettier** formats everything except Markdown. **Line endings are LF** (`.gitattributes`). With Windows' `core.autocrlf=true`, files can come out as CRLF and fail `format:check`.
- **Styling:** Tailwind v4, configured in CSS (`apps/web/src/index.css`). See [design-system.md](design-system.md).

## Git workflow

- Branch from an up-to-date `main`: `git fetch`, then `git checkout -b feat/<name> origin/main` (or `fix/<name>`, `chore/<name>`, `docs/<name>`).
- Open a PR **straight to `main`**. PR titles start with `feat:`, `fix:`, `chore:` or `docs:`.
- **CI must pass before merging** (branch protection on `main`). Merging to `main` deploys.

## CI

`.github/workflows/ci.yml` runs on every PR to `main` and every push to `main`:

1. `npm ci`
2. `npm run format:check`
3. `npm run lint`
4. `npm run typecheck`
5. `npm test`
6. `npm run build -w @least-count/web -w @least-count/server` (the same build Render runs)

A newer push to the same branch cancels the older run. Render deploys a commit on `main` only after its checks pass.

## Dependencies

- The root `package.json` pins `ws` to 8.23.1 or later through `overrides`, because `socket.io-client` pulls in a `ws` range with a known DoS bug.
- Run `npm audit` after changing Socket.io versions.
- Fonts are self-hosted (`@fontsource-variable/*`), so solo play works offline.
