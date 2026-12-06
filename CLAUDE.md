# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Least Count**: a web version of the Indian card game Least Count, with real-time multiplayer and bot opponents. The full spec (rules, host settings, UI, colors and fonts, and the phase-by-phase roadmap) is in `plan.md`. That file is gitignored, so it exists only locally; read it before starting a phase.

## Git workflow

- All development happens directly on the `dev` branch. There are no per-phase branches. `dev` is merged into `main` only once, after **all** phases are done. Don't sync `dev` with `main` between phases.
- **Claude may only check out and create branches.** Never run `git add`, `git commit`, or `git push`; the user does those.
- At the end of every phase, update this file (commands, architecture, status), then stop and wait for the user before starting the next phase.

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
| Bot simulation (1,000 random tables + win-rate table, ~1 min) | `npm run sim -w @least-count/engine [matches]` |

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

### How the engine works (`packages/engine/src`)

- **Reducer:** `applyAction(state, action)` in `LeastCountEngine.ts` returns `{ ok: true, state }` or `{ ok: false, error: { code, message } }`. It never throws for an illegal move, and it never mutates the input. `createMatch()` throws `RangeError` only for a bad setup (player count, duplicate ids, invalid config).
- **State** (`types.ts`) is plain serializable data. `GameState` holds everything, including the RNG state (`rngState`), so a seed plus the action list replays a match exactly.
  - Pile order: in `closedPile` and `openPile`, the **last** element is the top.
  - `openPile` is a list of `DropGroup`s, one per drop, each holding all the cards one player dropped that turn. The dealer's start card is the group with `playerId: null`.
  - These groups drive two rules. A **matching drop** compares against the top group (never the start card). The **pickable cards** are the group just below the current player's own drop.
- **Phases:** `AWAITING_ACTION` (Show or Drop) → `AWAITING_DRAW` (only after a non-matching drop) → next player. Show → `ROUND_END` → `NEXT_ROUND` deals again → eventually `MATCH_END`. There's no `LOBBY` phase; rooms are the server's job (Phase 5).
- **Reshuffle** happens eagerly in `endTurn()`: as soon as the closed pile is empty, every open group except the top one is shuffled into a new closed pile.
- **Scoring** (`AutoScoreEngine.ts`) is pure functions: `cardValue`, `handTotal`, `isWild`, `isWithinShowLimit`, and `scoreShow`. The engine applies the points, elimination and re-entry.
- **Never send `GameState` to a client.** `getPlayerView(state, playerId)` in `PlayerView.ts` is the only thing the server may send. It leaves out other players' cards, the closed pile's order and `rngState`. It does include each player's `knownCards`: cards they took from the open pile and still hold, which everyone saw.
- **Bots** (`BotPlayer.ts`): `chooseBotAction(view, level, rng)` takes a `PlayerView`, never a `GameState`, so bots can't cheat. It returns `null` when the bot has nothing to do. Bots never send `TIMEOUT` or `NEXT_ROUND`; whoever runs the game (server or solo UI) does that, and adds the "thinking" delay.
  - The level behaviour and tuning constants are documented at the top of the file.
  - Every level has a **stall breaker** (`STALL_TURNS`): after 30 turns per player in one round, the bot calls Show whenever allowed and always draws from the closed pile. Without it, two careful bots can trade the same low cards forever.
  - If you change bot logic, rerun `npm run sim` and check the win-rate table still ranks Hard > Medium > Easy.
- **Simulation:** `runBotMatch()` (`simulation.ts`) plays a whole bot-only match the same way the server will, and is deterministic for a seed. Bots get their own RNG stream (seed ^ constant), so their decisions never change how cards are dealt.
- **Host settings:** `RuleConfig.ts` lists them, with `RULE_OPTIONS` (the allowed values, for UI selectors), `DEFAULT_RULES` and `resolveRuleConfig()` (validates untrusted input).
- **Tests:** they sit next to the code.
  - `testing.ts` (not exported from the package) builds exact mid-round states from card labels, e.g. `scenario({ hands: { a: ['4S', 'KH'], b: ['JK'] }, known: { b: ['JK'] } })`. It also holds `findViolation()` (the invariant checker), `randomConfig()` and `randomTable()`.
  - `invariants.test.ts` plays random legal moves; `simulation.test.ts` plays 150 bot-only tables. Both check after every action that no card is lost or duplicated, and that a seed replays identically.
  - Per-action checks use plain code, not `expect`, which is far too slow at around a million calls.

## Status

- **Phase 0 (scaffold): done.**
- **Phase 1 (engine core): done.**
- **Phase 2 (bots): done** on `dev`, not yet committed. 128 tests pass.
- **Next: Phase 3 (design system):** color and font tokens in `apps/web/src/index.css`, the SVG `<Card>`, and the basic components.
