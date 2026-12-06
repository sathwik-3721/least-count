# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Least Count**: a web version of the Indian card game Least Count, with real-time multiplayer and bot opponents. The full spec (rules, host settings, UI, colors and fonts, and the phase-by-phase roadmap) is in `plan.md`. That file is gitignored, so it exists only locally; read it before starting a phase.

## Git workflow

- PRs go **feat → dev → main**. Phases 0–2 were built on `dev` and merged to `main`.
  - From Phase 3 on, each phase gets its own branch (`feat/<phase>`, e.g. `feat/design-system`), created from an up-to-date `dev` (`git fetch`, then `git checkout -b feat/<phase> origin/dev`). Its PR targets `dev`.
  - After every two feat PRs land in `dev`, one PR merges `dev` into `main`: phases 3 and 4, then 5 and 6.
- **Claude may only check out and create branches.** Never run `git add`, `git commit`, or `git push`; the user does those.
- At the end of every phase, update this file (commands, architecture, status), then stop and wait for the user before starting the next phase.

## Commands (run from the repo root; Node ≥ 20, npm workspaces)

| Task | Command |
|---|---|
| Install | `npm install` |
| Web and server together (web on :5173, server on :3001) | `npm run dev` |
| Build all workspaces | `npm run build` |
| Typecheck all workspaces | `npm run typecheck` |
| All tests (Vitest projects: `engine`, `server`, `web`) | `npm test` |
| Design-system preview | `npm run dev`, then open `http://localhost:5173/#/preview` |
| One project | `npx vitest run --project engine` |
| One test by name | `npx vitest run -t "health check"` |
| Lint / format | `npm run lint` / `npm run format` (Markdown is excluded from Prettier) |
| Bot simulation (1,000 random tables + win-rate table, ~1 min) | `npm run sim -w @least-count/engine [matches]` |

## Architecture

```
packages/engine   @least-count/engine: pure TS game engine (no dependencies)
apps/server       @least-count/server: Node HTTP + Socket.io, runs the engine on the server
apps/web          @least-count/web: Vite + React 19 + Tailwind v4 + Framer Motion (the `motion` package); solo play vs bots
```

- **The engine is the single source of truth for rules.** The server, single-player mode, and bots all call the same engine. Keep game logic out of `apps/*`.
- **The engine must stay pure and deterministic.** ESLint (`eslint.config.js`) blocks React, Socket.io, and Node imports, DOM and `process` globals, `Math.random`, and `Date.now` in `packages/engine/src`. Randomness comes from a seeded RNG stored in the game state, and time is passed in through actions.
- **The engine ships TypeScript source, not a build.** Its `exports` point at `src/index.ts`. Vite and tsx compile it directly, and the server build (`apps/server/tsup.config.ts`) bundles it in with `noExternal`.
- **The server is authoritative.** Clients only ever receive their own per-player view of the game, never other players' hands or the deck order. `createApp()` in `apps/server/src/app.ts` builds the server without starting it, so tests can listen on port 0.
- **TypeScript is strict** (`tsconfig.base.json`), including `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, and `verbatimModuleSyntax` (so use `import type` for types). Each workspace has its own `tsconfig.json` and is typechecked with `tsc` (no emit).
- **Tailwind v4** is configured in CSS, not in a `tailwind.config` file. The design tokens live in the `@theme static` block in `apps/web/src/index.css` (see below).

### Design system (`apps/web/src`)

- **Tokens:** every color and font is a variable in the `@theme static` block of `index.css`.
  - `--color-*: initial` removes Tailwind's stock palette, so only our tokens exist as utilities (`bg-panel`, `text-primary`, `text-on-primary`, `font-card`…).
  - `static` keeps every variable in the output, because SVG attributes use them through `var()`, which Tailwind can't see.
  - Custom utilities: `felt` (table surface) and `numeric` (tabular numbers).
- **Contrast is tested.** `theme/contrast.test.ts` parses the colors out of `index.css` and checks every pair in `CONTRAST_PAIRS` (`theme/contrast.ts`) against WCAG AA: 4.5 for text, 3 for UI parts.
  - When you add a token or a new color pairing, add the pair there.
  - The web Vitest project needs `css: true`, or `?raw` CSS imports come back empty.
- **Fonts are self-hosted** through `@fontsource-variable/*` (Inter, Bricolage Grotesque, Fraunces), so solo play works offline.
- **Components** are in `ui/` (import from `./ui`): `Card`, `Button`, `Panel`, `Pill`, `Modal` and stroke icons.
  - `<Card>` is a 100×140 SVG and purely visual; wrap it in a button to make it pickable.
    - Suits are SVG paths, not ♠♥♦♣ characters, which iOS renders as emoji.
    - Props: `faceDown`, `wild` (lavender glow and star badge), `selected`, `fourColor`, `size`.
  - Colors never carry meaning alone: danger, joker and turn states always come with an icon or label (plan.md §5).
  - `Modal` uses the native `<dialog>` and is controlled by its `open` prop.
  - Helpers that aren't components go in separate files (`cardText.ts`), or ESLint's react-refresh rule warns.
- **Preview page:** `preview/Preview.tsx`, lazy-loaded at `#/preview`. It shows every token, card and component state, plus a live contrast table.
- **Component tests** render to static HTML with `react-dom/server` in a Node environment; there's no jsdom.
- **Line endings:** `.gitattributes` forces LF. With `core.autocrlf=true`, Windows checks files out as CRLF, which fails `npm run format:check`.

### Solo play (`apps/web/src/game`, `apps/web/src/screens`)

- **Screens are React state, not URLs** (`App.tsx`: home → setup → play), so the browser's Back button can't drop you out of a match. Only `#/preview` has a URL.
- **`game/solo.ts` is the pure controller.** No React, timers or `Date.now`; time comes in as a `now` argument. It holds `SoloGame`: the engine state, bot levels, the bot RNG, a move log and `turnStartedAt`.
  - `applySoloAction` applies any action and writes plain-English log lines.
  - `nextBotStep` returns what a bot wants to do next, or null when it's the human's move.
  - `startNextRound` settles any bot re-entries, then deals.
  - `finishMatchInstantly` backs the "Skip to the result" button for a human who is out.
  - The human is always `HUMAN_ID` (`'you'`) in seat 1, and plays first.
- **`game/useSoloGame.ts` adds the timing.** Every update goes through `update()`, which keeps a ref and the state in step, so timers always act on the latest game.
  - Bots act one step at a time after a "thinking" delay (`botDelay`).
  - The human's turn timer sends `TIMEOUT`. It runs for the whole turn: dropping doesn't restart it.
  - The next-round countdown (`NEXT_ROUND_SECONDS`) pauses while the human has a re-entry choice.
- **`game/view.ts`** holds UI helpers over a `PlayerView`: hand sorting, wild checks, the matching-drop check and same-rank multi-select.
- **Animation:** cards use their engine id as a Framer Motion `layoutId`, so a card glides from your hand to the open pile, and from the pile into a hand. `MotionConfig reducedMotion="user"` in `App.tsx` honours the OS setting.
- **Layout:** below `md`, opponents sit in a wrapped row above a rounded felt. From `md`, they sit on the top arc of an oval felt (`seatPosition` in `Table.tsx`), with a scoreboard drawer on the right.
- **Saved between visits:** the last setup and the four-color preference, in `localStorage`. `game/storage.ts` validates everything it reads.
- **Tests:**
  - `game/solo.test.ts` plays whole matches with the human seat on autopilot.
  - `screens/table/render.test.tsx` plays a match and renders every table component at sampled steps, so a render crash in any phase fails the build.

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

- **Phases 0–2 (scaffold, engine core, bots): done**, merged to `main`.
- **Phase 3 (design system): done**, merged to `dev`.
- **Phase 4 (solo table): done** on `feat/solo-table`, not yet committed. 153 tests pass. Not yet played through in a real browser.
- **Next:** a `dev` → `main` PR for phases 3 and 4, then Phase 5 (multiplayer): Socket.io rooms, the lobby, a server-side timer and reconnects.
