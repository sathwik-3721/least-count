# Architecture

Least Count is a TypeScript monorepo (npm workspaces) with four packages. One Node service runs the game server and also serves the built web app.

```
packages/engine    @least-count/engine    Pure game engine: rules, scoring, bots (no dependencies)
packages/protocol  @least-count/protocol  Socket.io message types, room constants, the move log
apps/server        @least-count/server    Node HTTP + Socket.io rooms; runs matches with the engine
apps/web           @least-count/web       Vite + React 19 + Tailwind v4 + Motion: solo and online play
```

```
            ┌─────────────────────────────── browser ───────────────────────────────┐
            │  apps/web                                                              │
            │   solo: game/solo.ts ──► engine (runs locally, bots included)          │
            │   online: net/useOnline.ts ◄── Socket.io ──┐                           │
            └────────────────────────────────────────────│───────────────────────────┘
                                                         │ RoomView (per player)
            ┌──────────────────── apps/server ───────────┴──────────────────────────┐
            │  rooms/socket.ts ─► rooms/Room.ts ─► engine (authoritative)            │
            │  static.ts serves apps/web/dist; /health for wake-up pings             │
            └────────────────────────────────────────────────────────────────────────┘
```

## Principles

### The engine is the single source of truth for rules
The server, solo play and bots all call the same engine. Game logic stays out of `apps/*`.

### The engine is pure and deterministic
- No I/O, no clock, no `Math.random`. ESLint enforces this in `packages/engine/src` and `packages/protocol/src`.
- Randomness comes from a seeded RNG (sfc32, four 32-bit words) stored in the game state. Time is passed in through actions (for example `TIMEOUT`).
- So a seed plus the list of actions replays a match exactly, which the tests rely on.
- Online, the server seeds every match from `crypto.getRandomValues` (128 bits), so a player can't work out the deck from their own cards.

### A reducer that never throws for a bad move
`applyAction(state, action)` returns `{ ok: true, state }` or `{ ok: false, error: { code, message } }`, and never mutates its input. `createMatch()` throws only for a bad setup (player count, duplicate ids, invalid rules).

### The server is authoritative, and clients see only their own view
- `GameState` (every hand, the deck order, the RNG) **never** leaves the server.
- `getPlayerView(state, playerId)` builds what one player may see: their own hand, everyone's card counts and scores, the open pile, the round history. The server sends only that.
- Bots get the same `PlayerView` (with perfect memory of pickups), so they can't cheat either. See [bot-algorithm.md](bot-algorithm.md).

## The engine (`packages/engine/src`)

| File | What's in it |
|---|---|
| `LeastCountEngine.ts` | `createMatch`, `applyAction`, the phase machine, re-entry |
| `AutoScoreEngine.ts` | Pure scoring: `cardValue`, `handTotal`, `isWild`, `scoreShow` |
| `PlayerView.ts` | `getPlayerView`, the only state a client or bot may see |
| `BotPlayer.ts` | `chooseBotAction(view, level, rng)` for Easy, Medium and Hard |
| `RuleConfig.ts` | House rules: `RULE_OPTIONS`, `DEFAULT_RULES`, `resolveRuleConfig` (validates untrusted input) |
| `rng.ts`, `deck.ts` | The seeded RNG, decks, card labels |
| `simulation.ts` | `runBotMatch`: a whole bot-only match, used by tests and `npm run sim` |
| `testing.ts` | Test helpers: `scenario()` builds exact states from card labels, and `findViolation()` is the invariant checker |

**Phases:** `AWAITING_ACTION` (Show or drop) → `AWAITING_DRAW` (only after a drop that isn't a match) → next player. A Show leads to `ROUND_END`, then `NEXT_ROUND` deals again, until `MATCH_END`.

**State** is plain serializable data. Pile order: the **last** element is the top. The open pile is a list of drop groups (one per drop), and the dealer's start card is a group with no player. `roundHistory` keeps one small summary per finished round for the score table.

## The protocol (`packages/protocol/src`)

The contract between browser and server:

- Typed Socket.io events (`ClientToServerEvents`, `ServerToClientEvents`), `RoomView`, `ClientAction` (a move without `playerId`; the server fills it in) and timing constants.
- **The move log** (`log.ts`), shared by solo and online. Each entry has an `actorId`, so every reader sees "You dropped 7♠" or "Ravi dropped 7♠". A closed-pile draw carries a private "drew 4♦" that `logFor()` strips from everyone else's copy. Entries carry a typed `cue` that drives sounds.

Details: [multiplayer.md](multiplayer.md).

## The server (`apps/server/src`)

- `app.ts`: `createApp()` builds the HTTP server without starting it, so tests listen on port 0.
- `rooms/Room.ts`: one room (seats, host settings, the running match), with no Socket.io code. Time, randomness and outgoing events are injected, so tests drive it with fake timers.
- `rooms/socket.ts`: validates every payload, maps sockets to seats, and sends each player their own `RoomView` after every change.
- `static.ts`: serves `apps/web/dist` from memory (gzipped), with hashed assets cached for a year and everything else `no-cache`.

## The web app (`apps/web/src`)

- **Screens are React state, not URLs** (`App.tsx`), so the browser's Back button can't drop you out of a match. Only `#/preview` (the design-system page) has a URL. Invites are `?room=CODE`.
- **Solo play runs entirely in the browser:** `game/solo.ts` is a pure controller over the engine, and `game/useSoloGame.ts` adds bot "thinking" delays and timers. A refresh resumes the match (sessionStorage).
- **Online play:** `net/useOnline.ts` holds the socket and turns requests into promises. `screens/online/*` has the entry form, lobby and game.
- **One table for both modes:** `screens/table/TableView.tsx` shows a `PlayerView` and reports moves. Solo (`Table.tsx`) and online (`OnlineGame.tsx`) drive it with different props.
- **Offline:** a small service worker (`apps/web/sw.js`) caches the built app, so solo play works with no network. See [deployment.md](deployment.md).
- Look and feel: [design-system.md](design-system.md).

## Repository layout

```
.github/workflows/ci.yml   CI: format, lint, typecheck, tests, build
render.yaml                Render Blueprint (one web service)
.nvmrc                     Node version for CI (22)
eslint.config.js           Lint rules, including engine purity
docs/                      These docs
packages/ apps/            The code (above)
```
