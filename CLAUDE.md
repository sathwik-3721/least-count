# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Least Count**: a web version of the Indian card game Least Count, with real-time multiplayer and bot opponents. The full spec (rules, host settings, UI, colors and fonts, and the phase-by-phase roadmap) is in `plan.md`. That file is gitignored, so it exists only locally; read it before starting a phase.

## Git workflow

- PRs go **straight to `main`** (since December 2026; `dev` is retired). Each change gets its own branch, `feat/<name>` or `fix/<name>`, created from an up-to-date `main` (`git fetch`, then `git checkout -b fix/<name> origin/main`). Merging to `main` deploys (see Deploy).
- **Claude may create branches and commit** (since December 17, 2026). Push or open a PR only when the user asks for it. Never commit to `main` or merge a PR; stage files by name, so unrelated untracked files stay out.
- At the end of every change, update this file (commands, architecture, status), then stop and wait for the user.
- **Docs for people** live in `README.md` and `docs/` (game rules, architecture, multiplayer events, bot algorithm, development, deployment, design system; `docs/README.md` is the index). When a change alters something they describe (a rule, an event, a command, deploy behaviour, the bots), update the matching doc in the same change.

## Commands (run from the repo root; Node ≥ 20, npm workspaces)

| Task | Command |
|---|---|
| Install | `npm install` |
| Web and server together (web on :5173, server on :3001) | `npm run dev` |
| Build all workspaces | `npm run build` |
| Typecheck all workspaces | `npm run typecheck` |
| All tests (Vitest projects: `engine`, `protocol`, `server`, `web`) | `npm test` |
| Design-system preview | `npm run dev`, then open `http://localhost:5173/#/preview` |
| One project | `npx vitest run --project engine` |
| One test by name | `npx vitest run -t "health check"` |
| Lint / format | `npm run lint` / `npm run format` (Markdown is excluded from Prettier) |
| Bot simulation (1,000 random tables + win-rate table, ~1 min) | `npm run sim -w @least-count/engine [matches]` |
| Networked smoke test: 3 players and a bot play a full match against a running server (~3 min) | `npm run dev`, then `npm run smoke -w @least-count/server [url]` (default `http://localhost:5173`) |
| Open the dev site to phones on your network | `npm run dev -w @least-count/web -- --host` (Socket.io is proxied, so only port 5173 is needed) |
| Production build, locally (one server on :3002 serving the web app too) | `npm run build -w @least-count/web -w @least-count/server`, then `PORT=3002 npm start -w @least-count/server` |
| What CI runs (`.github/workflows/ci.yml`) | `npm ci`, `format:check`, `lint`, `typecheck`, `npm test`, then the Render build. Run the same before opening a PR |
| Deploy | Merge to `main`: Render deploys once CI passes (see Deploy below). Check it with `npm run smoke -w @least-count/server https://<render-url>` |

## Architecture

```
packages/engine   @least-count/engine: pure TS game engine (no dependencies)
packages/protocol @least-count/protocol: Socket.io message types, room constants, the move log (pure)
apps/server       @least-count/server: Node HTTP + Socket.io rooms; runs matches with the engine
apps/web          @least-count/web: Vite + React 19 + Tailwind v4 + Framer Motion (the `motion` package); solo and online play
```

- **The engine is the single source of truth for rules.** The server, single-player mode, and bots all call the same engine. Keep game logic out of `apps/*`.
- **The engine must stay pure and deterministic.** ESLint (`eslint.config.js`) blocks React, Socket.io, and Node imports, DOM and `process` globals, `Math.random`, and `Date.now` in `packages/engine/src` and `packages/protocol/src`. Randomness comes from a seeded RNG stored in the game state, and time is passed in through actions.
  - The RNG (`rng.ts`) is sfc32: four uint32s of state. `seedRng` takes one number (tests, sim, solo) or four words. The server seeds every match and its bots from `crypto.getRandomValues` (four words), because a 32-bit seed can be brute-forced from a player's own cards (issue #42).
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
  - Disabled controls are drawn with solid, muted colors (`panel-raised` / `text-muted`), never `opacity`, so nothing behind a sticky button shows through it.
  - Colors never carry meaning alone: danger, joker and turn states always come with an icon or label (plan.md §5).
  - `Modal` uses the native `<dialog>` and is controlled by its `open` prop.
  - Helpers that aren't components go in separate files (`cardText.ts`), or ESLint's react-refresh rule warns.
- **Motion** (Phase 6, following the emil-design-eng skill):
  - Easing tokens in `@theme`: `--ease-out` (entering, press feedback), `--ease-in-out` (moving on screen), `--ease-drawer`. The same curves and springs for Motion are in `ui/motion.ts` (`EASE_OUT`, `SPRING_UI`, `SPRING_SOFT`), along with `tilt()` (a stable per-card angle) and `fractionLeft()` (for timer rings and bars).
  - Every pressable thing scales to 0.97 on `:active`. Animate only `transform` and `opacity`, keep UI motion under 300 ms, and make exits faster than entrances.
  - `Modal` animates in CSS (`dialog.modal` in `index.css`, with `@starting-style`). `felt` is the cloth; add `felt-rail` for the table's padded edge.
  - Phones: `html, body` clip horizontal overflow, and `pt-safe` / `pb-safe` / `py-safe` (in `index.css`) pad for notches and home bars (`viewport-fit=cover`). Sticky bottom actions (setup, lobby) sit in a solid bar that fades up from `bg`, so content scrolls under them. Check phone layouts at 360 px: headless Chrome's `--window-size` can't go below ~500 px, so emulate the device through DevTools (`Emulation.setDeviceMetricsOverride`).
  - Scrollbars are themed globally in `index.css` (thin, `panel-border`, brighter on hover). `scroll-fade` fades a list's last line to hint there's more.
  - Reduced motion: the CSS rule stops keyframe loops but keeps short transitions. `Confetti` and `ShowReveal` skip themselves, and `AnimatedNumber` jumps straight to its value.
  - More components in `ui/`: `HoldButton` (press-and-hold; keyboard hold works, and assistive tech gets a two-step confirm), `AnimatedNumber`, `TimerRing`, `Spinner`, `ThinkingDots`, `Confetti`.
- **Lounge theme** (issue #37): menus and the lobby (Home, SoloSetup, OnlineEntry, Lobby, the Rejoining screen) use the `lounge` utility, a CSS-only dim club room with the vignette, painted on a fixed `::before`. Cards on it are `<Panel glass>` (the `glass` utility: translucent, `backdrop-filter: blur(10px)`, thin gold border, solid fallback). Sticky bottom bars there fade from `lounge`, not `bg`.
  - Tokens: `lounge`, `glass` (the darkest the glass gets; contrast is checked against it), `gold`, and `vip` / `vip-edge` / `vip-ring`. `font-serif` (Fraunces) is the uppercase `LEAST COUNT` title; `font-mono` (system stack) is for small labels.
  - The table stays `felt`. The **VIP Lounge** table preference (`Prefs.tableTheme: 'felt' | 'vip'`, in `lc.prefs.v1`) adds `felt-vip` to `TableView`'s root, which only redefines the `--color-felt*` variables, so cards and controls are unchanged. `screens/DisplayPrefs.tsx` holds both display toggles for SoloSetup and Lobby.
  - `ui/StatusDot.tsx`: a status light that always carries a label.
- **Emerald Royale** (palette, avatars, card backs; see `docs/design-system.md`):
  - Card backs: `ui/CardBack.tsx` (three inline SVG designs; tokens `back-emerald` / `back-midnight` / `back-burgundy` / `back-line`). `Card` reads `CardBackContext` (`ui/cardBackStyle.ts`), provided in `App.tsx` from `Prefs.cardBack`; a `back` prop overrides it (the picker in `DisplayPrefs`).
  - Avatars: `ui/Avatar.tsx` draws one of `AVATARS` (`ui/avatars.ts`, `AVATAR_COUNT` = 12 in protocol). `Prefs.avatar` is picked in SoloSetup and OnlineEntry (not in the Lobby: that would need a new event). Online, `room:create` / `room:join` carry an optional `avatar` (validated by `parseAvatar`, default 0) and `SeatView.avatar` sends it back; bots take `freeAvatar()` (the lowest unused). Solo works the same out from the seats (`soloAvatars` in `game/view.ts`), so nothing new is saved. `TableView` and `MatchEnd` take an `avatars` map next to `botLevels`.
  - `MatchEnd` sits on `lounge`: trophy, the winner's avatar in a gold glow, standings with avatars, and `ScoreHistory` with avatars and the lowest total highlighted.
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
  - `soloHint` (issue #32) returns what the Medium bot would do in the human's place, from the human's own `PlayerView` (no `botMemory`), so a hint never sees a hidden card. It uses its own RNG (`seedRng(hintsUsed + 1)`), so hints never change how the bots play, and counts `SoloGame.hintsUsed` (shown at match end; older saves load as 0).
  - The human is always `HUMAN_ID` (`'you'`) in seat 1, and plays first.
- **`game/useSoloGame.ts` adds the timing.** Every update goes through `update()`, which keeps a ref and the state in step, so timers always act on the latest game.
  - Bots act one step at a time after a "thinking" delay (`botDelay`).
  - The human's turn timer sends `TIMEOUT`. It runs for the whole turn: dropping doesn't restart it.
  - The next-round countdown (`NEXT_ROUND_SECONDS`) pauses while the human has a re-entry choice.
- **`game/view.ts`** holds UI helpers over a `PlayerView`: hand sorting, wild checks, the matching-drop check and same-rank multi-select.
- **Hint** (solo only, **switched off for now**: `hint={solo.hint}` is commented out in `Table.tsx`; uncomment to bring it back): `TableView`'s optional `hint` prop adds a **Hint** button (a lightbulb icon, `aria-label="Hint"`, so the button row fits at 360 px; below `sm` the idle Drop label is just "Drop") to `PlayerArea`, enabled on your move (action or draw phase). A drop hint selects its cards; every hint is also written out (`hintText()` in `game/view.ts`) in a polite live line under the buttons, which stays up until the view changes. Online games pass no `hint`.
- **Hand interactions** (`PlayerArea.tsx`, `useHandDrag.ts`): the hand fans in an arc. The fan rotation and the selected lift sit on an inner layer, because the outer button carries the `layoutId`, and a rotation there would fight the flight to the pile.
  - Drag a card (or the selection it belongs to) onto the open pile, or flick it upward, to drop. Drag a card down from the closed pile or a pickable card to draw. Taps and the buttons still work.
  - `dropLabel()` (`game/view.ts`) gives the Drop button its text. `showNeedsHold()` turns Show into a hold when the limit is "any" and the hand is over 10.
- **Hand feedback** (`PlayerArea`): one badge per card, in this order: "+" (same rank as your pick), a tick (matches the pile, `Prefs.matchMarks`, default on), "New" (`drawnCardId()`; `TableView` keeps it until your next drop). The hand-total block says "7 over" or ticks the Show limit, so a greyed-out Show explains itself.
- **First-game tips:** `tipFor(view, seen)` in `game/view.ts` picks one of `TIP_IDS` (drop, draw, show) for this moment of your turn. `TableView` (`tips` prop) floats it over the foot of the felt, so nothing moves. Closing it or making the move adds it to `Prefs.tipsSeen`, so each shows once per device.
- **How to play** (`RulesModal`) opens from Home, the lobby's House rules panel and the House rules section of `Scoreboard` (`onShowRules`). `TableView` closes the Scores sheet first, so dialogs never nest.
- **Bad Show wording:** `badShowText()` in `game/view.ts` names the lowest other hand ("Ravi had 3, you had 4: penalty +25.").
- **Turn state and accessibility** (#54, #55):
  - `turnStatus(view)` in `game/view.ts` is the one place that words the current phase. The line over your hand gets a gold outline on your turn.
  - Live regions: each move once (`TableView`), your own turn (`StatusLine`), and one "5 seconds left" alert. Never put a countdown inside a live region: it would be read every second.
  - Keyboard focus: a move removes the focused control, so `TableView` passes the focus to the closed pile (if you draw next) or `[data-hand]`. Match end focuses its heading. Don't put Motion's `whileTap` on something inside a button: it makes a second Tab stop.
  - The table is a `<main>` with the round as its `<h1>`; seats and the open pile are labelled groups.
- **Sound and haptics** (issue #33): `game/sound.ts` makes short Web Audio tones (no files, one shared `AudioContext` per page, woken by `unlockAudio` on every tap or key, which also recovers after iOS suspends it) and wraps `navigator.vibrate`. `game/useGameFeedback.ts` drives them from `TableView`:
  - Moves come from the log's typed `cue` (`LogCue` in `protocol/src/log.ts`, set in `describeAction`, never parsed from text): drop, matching drop, draw, Show, Bad Show and the match win (your own only, `cueFor`). When one move writes several entries, only the last cue plays.
  - Your turn starting (`yourTurn`, so not during the deal) chimes and buzzes; the last 5 s of **your** timer tick, with a buzz at 5. Any Show buzzes.
  - `Prefs.sound` (default on, quiet) with `SoundToggle` (speaker icon, `aria-pressed`) in the table header (solo and online, `TableView`'s `sound` prop) and next to How to play on Home.
- **Score history UI:** `scoreHistory(view)` in `game/view.ts` turns `roundHistory` into rows (points, running total, and marks from recorded data only: Show, Bad Show, Out, Back at N; null for a round sat out). `screens/table/ScoreHistory.tsx` draws it with a sticky name column and a Total equal to the standings, scrolls sideways, and opens on the latest rounds. It's the Scores section of `Scoreboard` (it replaced the per-player progress bars; before the first Show it's names and totals of 0) and "Score history" on `MatchEnd`. Old solo saves load with an empty history.
- **Show reveal:** `ShowReveal.tsx` plays for about 1.5 s before `RoundEndModal`. `TableView` tracks the last revealed round, so a refresh during round-end goes straight to the modal.
- **Shuffle and deal** (`DealAnimation.tsx`): each new round, a riffle at the closed pile, then face-down cards fly round the table from the dealer's left (`dealOrder()` in `game/view.ts`), then your hand turns face-up and the Open Joker flips. Cards leave the deck one at a time (player 1, player 2, … then round again), `DEAL_STAGGER_MS` (110 ms) apart, each flying for `DEAL_FLIGHT_MS` (550 ms), after a `DEAL_SHUFFLE_MS` riffle. The gap shrinks so a big table's deal spreads over at most 3.5 s. `dealAnimationMs(cardsDealt(game))` in `packages/protocol/src/room.ts` gives the total (about 4 s for 4 players × 7 cards).
  - Targets are found by data attributes, so it fits every layout: the deck is `data-deal-origin` (closed pile), and each player's visible `data-deal-target="<id>"` (seats, your hand).
  - The game waits for it: after every deal, `Room` and `solo.ts` set `turnStartedAt` `dealAnimationMs(...)` in the future, so the turn timer and the first bot's delay start after the deal. `turnElapsedMs` is negative during that window.
  - `TableView` tracks `dealtRound` (like `revealedRound`): it plays only when the first turn still lies ahead, so a refresh or late join doesn't replay it. Tap or a key skips it; reduced motion skips it.
  - A mid-round reshuffle (the closed pile grows) plays only the riffle (`mode="shuffle"`), without pausing the game.
- **Animation:** cards use their engine id as a Framer Motion `layoutId`, so a card glides from your hand to the open pile, and from the pile into a hand. `MotionConfig reducedMotion="user"` in `App.tsx` honours the OS setting.
- **Layout:** below `md`, opponents sit in a grid above a rounded felt (one row for up to 4, then two). From `md`, they sit on the top arc of an oval felt (`seatPosition` in `TableView.tsx`; seats near the top rise until their bottom edge is just inside the rim, so they clear the piles), with a scoreboard drawer on the right. In the drawer, Scores and House rules always show and Moves scrolls in the space left (`Scoreboard` `layout="drawer"`; the phone modal uses `"sheet"`).
- **Landscape phones:** the `landscape-short:` variant (`index.css`: landscape and at most 32rem tall) wins over `md:` (custom variants come later in the CSS). The table becomes one row: compact seats (`Seat compact`) in columns down both sides of an oval felt (`SideSeats`), no drawer (Scores opens the modal), and `PlayerArea` as a grid row (hand total · hand · buttons). `px-safe` pads for side notches. Check it at 844×390 and 740×360.
- **Orientation preference:** `Prefs.orientation` (`auto` default, `portrait`, `landscape`) in "Your display". `game/useOrientationLock.ts` goes fullscreen and calls `screen.orientation.lock` where allowed (Android Chrome; needs a tap, so solo tries it right after Start and the hint has a "Turn it for me" button). Elsewhere (iOS, desktop) `TableView` shows a dismissible "Turn your phone…" hint on touch devices held the other way. The layout itself always follows the real viewport; there's no CSS rotation (it would break drag and `layoutId` flights).
- **Saved between visits:** the last setup and the display preferences (four-color, table theme, reactions mute, sound, orientation), in `localStorage`. `game/storage.ts` validates everything it reads (`parseSetup`, `parsePrefs`).
- **Refresh resumes a solo match:** `useSoloGame` saves the whole `SoloGame` to **sessionStorage** (`lc.soloMatch.v1`, per tab) after every change. `App.tsx`'s `initialScreen()` restores it (`parseSoloMatch`), restarting the current turn's clock. Leaving the table, Change setup and every new deal (`newMatch()`) clear it.
- **Tests:**
  - `game/solo.test.ts` plays whole matches with the human seat on autopilot.
  - `screens/table/render.test.tsx` plays a match and renders every table component at sampled steps, so a render crash in any phase fails the build.

### Multiplayer (`apps/server/src/rooms`, `apps/web/src/net`, `apps/web/src/screens/online`)

- **`packages/protocol`** is the contract between browser and server.
  - It defines the typed Socket.io events (`ClientToServerEvents` / `ServerToClientEvents`), `RoomView`, `ClientAction` (a move without `playerId`; `toEngineAction` adds it), the room-code rules and the timing constants.
  - Every client request takes an ack callback and gets back `{ ok: true } | { ok: false, error }`.
- **The move log** (`protocol/src/log.ts`) is shared by solo and online play.
  - Each entry has an `actorId` plus the rest of the sentence, so every reader sees "You…" or "Ravi…" (`formatLogEntry`, and `logText` in `web/src/game/view.ts`).
  - A closed-pile draw also carries `privateText` ("drew 4♦"). `logFor()` strips it from everyone else's copy, so never send the raw log.
- **`Room`** (`server/src/rooms/Room.ts`) owns one room: seats, host settings and the running match. It has no Socket.io code.
  - Time, randomness and outgoing events are injected (`Clock`, `random`, `RoomEvents`), so `Room.test.ts` drives everything with Vitest fake timers.
  - One game timer moves the match on: a bot's move (after a thinking delay), the human turn timer (TIMEOUT), or the next deal `NEXT_ROUND_SECONDS` after a Show (sooner if everyone is ready). `scheduleGameTimer()` re-arms it after every change; a bot's delay counts from `stepStartedAt` (the last move), so re-arming never adds time.
  - Rule breaks throw `RoomError`, whose message goes back to the player. Anything else is logged and answered with a generic error.
  - Only `view(playerId)` leaves the room. `state` is for tests.
- **Ready between rounds:** `game:nextRound` means "I'm ready", from anyone seated (it kept its old host-only name so cached old clients still work). `dealIfReady()` deals once every connected person is in `ready` (`RoomView.ready`); `disconnect` and `afterHumanLeft` call it too, so nobody who left holds up the table. Don't call it from `changed()`: bot re-entries pass through there mid-deal.
- **Seats and reconnects:** each browser tab keeps a secret token in `sessionStorage` (`web/src/net/session.ts`), so a refresh resumes the same seat (`room:resume`), and each tab is its own player.
  - A dropped player's seat is held for `SEAT_HOLD_SECONDS` (60). After that, a lobby seat is freed; mid-game, a Medium bot plays the seat (`botControlled`) until the player returns.
  - Leaving mid-game, or being removed by the host (allowed only once disconnected), turns the seat into a bot for good: engine seats can't change mid-match.
  - Back to the lobby frees the seats of players still away with a stand-in playing for them, so they don't block the next match.
  - **Rematch** (issue #34): `game:rematch` (host only, only at `MATCH_END`) runs `Room.rematch()`, which deals a fresh match with the same seats and rules through the same `dealMatch()` as `start()`. Seats a bot took over stay bots; a stand-in keeps playing an absent player's seat, and they can still come back. `RoomView.matchNumber` goes up with every deal, and `OnlineGame` keys `TableView` on it, so a rematch's round 1 gets a fresh table (deal animation, Show reveal). The host's match-end buttons are **Play again** and **Back to the lobby**.
  - The host role passes to a connected player when the host leaves or their hold runs out. The room closes when no humans are left.
  - A duplicated tab shares the token: the newest tab takes the seat, and the old one gets `room:removed` with `replaced`.
  - One socket holds one seat: when a socket sits somewhere new (`sit()` in `socket.ts`), its old seat goes offline and gets the usual hold.
- **Socket layer** (`rooms/socket.ts`):
  - It validates every payload (`validate.ts`) and maps sockets to seats.
  - After each room change, it sends each connected player their own `RoomView`.
  - `maxHttpBufferSize` is kept small, and the number of rooms is capped (`MAX_ROOMS`, and `MAX_ROOMS_PER_IP` open rooms per creating address).
  - Wrong room codes are limited per address (`findRoom()`: `MAX_WRONG_CODES` a minute, then every join is refused). `room:resume` isn't limited, because the web app forgets its seat on a refusal; it answers `SEAT_GONE` for unknown rooms and tokens alike, so it can't test codes.
  - `clientIp()` reads `cf-connecting-ip` (Render is behind Cloudflare), never `x-forwarded-for`, which clients can fake. If hosting moves, change it, or everyone shares one limit.
  - The default `random` is crypto-backed: room codes must not be predictable.
- **Emoji reactions** (issue #36): `room:react` sends one of the fixed `REACTIONS` (`protocol/src/room.ts`); the server answers everyone seated in that room with `room:reaction`.
  - `validate.ts` (`parseReaction`) refuses anything not in the list. `Room.react()` only works while playing and rate limits each player on the room's clock: one per `REACTION_MIN_GAP_MS` (1 s) and `REACTION_BURST` (5 in 10 s). Refusals come back as `RoomError` "Slow down a little".
  - Reactions are fire-and-forget: they never touch room state, the move log or `onChange`. `RoomEvents.onReaction` carries them, and `socket.ts` emits only to that room's seated sockets.
  - Web: `useOnline` keeps `reactions` (one per player, cleared after `REACTION_SHOW_MS`, with an `id` so a repeat replays) and a `react()` action. `screens/table/Reactions.tsx` has `ReactionBubble` (pop in under 300 ms, float up, fade; instant under reduced motion) and `ReactionTray` (header **React** button, six emojis, mute checkbox). `TableView` takes an optional `reactions` prop, so solo play has none.
  - `Prefs.muteReactions` (in `lc.prefs.v1`) hides other players' reactions; your own still show. It's in the tray and in the lobby's `DisplayPrefs` (`showReactions`). Emoji names for screen readers are in `game/reactions.ts`.
- **Pending moves:** `TableView` wraps `act`. When it returns a promise (online), the move's cards (or SHOW) dim at once and further moves are ignored until the server answers. It isn't a predicted move: nothing lands until the new state arrives, which the server sends before its ack.
- **Clock skew:** the server sends `turnElapsedMs`, not a timestamp. The client adds it to the moment the state arrived, so timers look right whatever each device's clock says.
- **Web:**
  - `net/useOnline.ts` holds the one socket for the online screens, resumes the saved room on every (re)connect, and turns requests into promises (8 s timeout).
  - `screens/online/Online.tsx` picks the entry form, the lobby or `OnlineGame`.
- **One table for both modes:** `screens/table/TableView.tsx` only shows a `PlayerView` and reports `ClientAction`s.
  - `Table.tsx` (solo) and `OnlineGame.tsx` (online) drive it.
  - Differences come in as props: `ready` (who has tapped Ready; solo has none, so its button just deals), `seatNotes` for offline players, and the `matchEnd` buttons.
- **Invite links** are `?room=CODE` (`inviteLink()`). Older `#/join/CODE` links still work. `inviteCodeFromLocation()` in `net/session.ts` reads both and validates them with `isValidRoomCode`.
  - On start, `App.tsx` checks in this order: an invite opens Join with the code filled in, then a saved solo match, then a saved room (resume), then home. An effect strips the invite from the URL (not the state initializer, which StrictMode runs twice).
  - The lobby has a one-click **Copy invite link** button, plus **Share** where `navigator.share` exists.
- **Cold start:** Home calls `wakeServer()` (`net/health.ts`) on mount. It sends one silent `GET /health` per page load, retrying for about a minute if that fails, and `useServerStatus()` drives a labelled status dot.
  - Vite proxies `/health` in dev. The server answers it with `no-store` and CORS `*`. The ping checks the JSON `ok`, because a dev SPA fallback answers 200.
  - While the socket isn't connected, `OnlineEntry` shows `ServerWaking` ("Waking up game server (~30s)…") with **Play vs bots while waiting** (`onPlayBots`, which opens setup).
  - `useOnline` keeps `resuming` true until the server actually answers `room:resume`, retrying a timed-out ask while connected. The Rejoining screen shows the waking message while disconnected.
- **Dev wiring:** Vite proxies `/socket.io` to the server on :3001, so the browser always talks to its own origin. In production the server serves the web app itself, so it's the same origin there too. (`VITE_SERVER_URL` at build time and `CORS_ORIGINS` on the server still work, if the web app is ever hosted separately.)

### Deploy

- **One Render free web service** (`render.yaml`: `least-count-server`, Singapore, `/health` check) runs the game server **and serves the built web app** from the same origin. So there's no CORS and no `VITE_SERVER_URL` in production: the client connects to the page's own origin, as it does through the Vite proxy in dev.
- **CI** (`.github/workflows/ci.yml`, GitHub Actions, Node from `.nvmrc`: 22, the same as `NODE_VERSION` in `render.yaml`; change both together): on every PR to `main` and every push to `main`, it runs format check, lint, typecheck, all tests and the Render build. A newer push cancels the older run. Branch protection on `main` should require the `check` job (set in GitHub settings).
- **Deploying is merging to `main`:** `autoDeployTrigger: checksPass`, so Render deploys a commit only after its GitHub checks pass (no checks or a failed one: no deploy). The build runs `npm ci && npm run build -w @least-count/web -w @least-count/server`. The service was created once as a Blueprint (Render → New → Blueprint → this repo, branch `main`). Later `render.yaml` edits on `main` sync by themselves.
- **Static serving** (`apps/server/src/static.ts`, built-ins only):
  - `index.ts` passes `apps/web/dist` (or `WEB_DIST`) to `createApp({ staticDir })`, only once `index.html` exists there, so `npm run dev` is unaffected.
  - GET/HEAD only. Paths can't escape the folder. `/assets/*` is cached for a year (immutable); everything else is `no-cache`. Text is gzipped once and kept in memory.
  - No SPA fallback: routing is hash-based.
  - `/health` and Socket.io's `/socket.io/*` are handled before it.
- **Free-tier sleep:** the service sleeps after ~15 min idle, and nothing keeps it awake on purpose (the game is played occasionally). The next visit waits 30–60 s before the page loads, and open rooms are lost. The online entry screen says the server is waking up after 5 s of connecting.
- **Installable app and offline solo** (issue #35), no plugin:
  - `apps/web/public/manifest.webmanifest` and `public/icons/` (192, 512, maskable 512, apple-touch 180; rendered from `favicon.svg` with headless Chrome), linked from `index.html`.
  - `apps/web/sw.js` is the service worker. The `serviceWorker()` plugin in `vite.config.ts` fills in every built file (bundle plus `public/`) and a version hashed from their contents at build time, so each deploy changes `/sw.js`. It precaches them all, serves `/` (invites included) and built files cache-first, and leaves everything else (Socket.io, `/health`) to the network. A new worker installs in the background, deletes old caches, and the next visit runs the new app.
  - `main.tsx` registers it in production builds only, so `npm run dev` never has a worker. `static.ts` serves `/sw.js` and the manifest `no-cache` (tested).
  - Offline, `ServerWaking` says so ("You're offline…", from `navigator.onLine`) instead of the waking message.
  - Checked in headless Chrome against a production build: registers, takes control, reloads an invite link offline, and a changed `sw.js` swaps the cache on the next visit.
- `ui/ErrorBoundary.tsx` (in `main.tsx`) shows a Reload screen instead of a blank page after a render crash.
- **Dependencies:** the root `package.json` uses `overrides` to pin `ws` to ≥ 8.23.1. `socket.io-client`'s `engine.io-client` asks for a `ws` range with a known DoS bug. Run `npm audit` after changing Socket.io versions.

### How the engine works (`packages/engine/src`)

- **Reducer:** `applyAction(state, action)` in `LeastCountEngine.ts` returns `{ ok: true, state }` or `{ ok: false, error: { code, message } }`. It never throws for an illegal move, and it never mutates the input. `createMatch()` throws `RangeError` only for a bad setup (player count, duplicate ids, invalid config).
- **State** (`types.ts`) is plain serializable data. `GameState` holds everything, including the RNG state (`rngState`), so a seed plus the action list replays a match exactly.
  - Pile order: in `closedPile` and `openPile`, the **last** element is the top.
  - `openPile` is a list of `DropGroup`s, one per drop, each holding all the cards one player dropped that turn. The dealer's start card is the group with `playerId: null`.
  - These groups drive two rules. A **matching drop** compares against the top group, which on a round's first turn is the dealer's start card (since issue #37: dropping a 4 on a starting 4 skips the draw). The **pickable cards** are the group just below the current player's own drop.
  - The matching check lives in `drop()` / `isMatchingDrop()` and is mirrored in `BotPlayer.chooseDrop` and `web/src/game/view.ts` (`isMatchingSelection`); change all of them together.
- **Phases:** `AWAITING_ACTION` (Show or Drop) → `AWAITING_DRAW` (only after a non-matching drop) → next player. Show → `ROUND_END` → `NEXT_ROUND` deals again → eventually `MATCH_END`. There's no `LOBBY` phase; rooms are the server's job (Phase 5).
- **Reshuffle** happens eagerly in `endTurn()`: as soon as the closed pile is empty, every open group except the top one is shuffled into a new closed pile.
- **Score history** (issue #53): `GameState.roundHistory` holds one `RoundSummary` per finished round (caller, outcome, each player's points, `scoreAfter`, `eliminated`, and any `reentries` after it), with no hands, so views stay small. `show()` appends it, `reenter()` adds to the last one, `nextRound()` carries it, and `getPlayerView` exposes it. `findViolation` checks it after every action: one entry per finished round, and it agrees with every score.
- **Scoring** (`AutoScoreEngine.ts`) is pure functions: `cardValue`, `handTotal`, `isWild`, `isWithinShowLimit`, and `scoreShow`. The engine applies the points, elimination and re-entry.
- **Tied Show** (host rule `tiedShowContinues`, default off = Bad Show): `show()` turns down a Show that equals the lowest other total and sets `round.tiedShowTurn`, which blocks another Show that turn (`canShow`, so bots drop instead of looping). An empty-handed caller still gets a Bad Show. Only the caller's view has `showTied` (the pop-up in `TableView`); the move log tells everyone there was a tie, without the total or who tied.
- **Never send `GameState` to a client.** `getPlayerView(state, playerId)` in `PlayerView.ts` is the only thing the server may send. It leaves out other players' cards, the closed pile's order and `rngState`.
  - Each player's `knownCards` are the cards they took from the open pile and still hold. Other players' known cards are included only when the host rule `showPickups` is on (default off). Your own are always included.
  - Bots call `getPlayerView(state, id, { botMemory: true })`, which always includes known cards (perfect memory). Never pass `botMemory` for a view sent to a person.
- **Bots** (`BotPlayer.ts`): `chooseBotAction(view, level, rng)` takes a `PlayerView`, never a `GameState`, so bots can't cheat. It returns `null` when the bot has nothing to do. Bots never send `TIMEOUT` or `NEXT_ROUND`; whoever runs the game (server or solo UI) does that, and adds the "thinking" delay.
  - The level behaviour and tuning constants are documented at the top of the file.
  - Every level has a **stall breaker** (`STALL_TURNS`): after 30 turns per player in one round, the bot calls Show whenever allowed and always draws from the closed pile. Without it, two careful bots can trade the same low cards forever.
  - If you change bot logic, rerun `npm run sim` and check the win-rate table still ranks Hard > Medium > Easy.
- **Simulation:** `runBotMatch()` (`simulation.ts`) plays a whole bot-only match the same way the server will, and is deterministic for a seed. Bots get their own RNG stream (seed ^ constant), so their decisions never change how cards are dealt.
- **Host settings:** `RuleConfig.ts` lists them (for example Show limit: ≤ 3, ≤ 5 (default), ≤ 7, ≤ 10 or any; Picked-up cards: hidden (default) or shown). A new field there shows up in the setup and lobby screens once it's added to `RULE_FIELDS` in `web/src/game/rules.ts`. The file also exports `RULE_OPTIONS` (the allowed values, for UI selectors), `DEFAULT_RULES` and `resolveRuleConfig()` (validates untrusted input).
- **Tests:** they sit next to the code.
  - `testing.ts` (not exported from the package) builds exact mid-round states from card labels, e.g. `scenario({ hands: { a: ['4S', 'KH'], b: ['JK'] }, known: { b: ['JK'] } })`. It also holds `findViolation()` (the invariant checker), `randomConfig()` and `randomTable()`.
  - `invariants.test.ts` plays random legal moves; `simulation.test.ts` plays 150 bot-only tables. Both check after every action that no card is lost or duplicated, and that a seed replays identically.
  - Per-action checks use plain code, not `expect`, which is far too slow at around a million calls.

## Status

- **Phases 0–2 (scaffold, engine core, bots): done**, merged to `main`.
- **Phases 3–4 (design system, solo table): done**, merged to `main`.
- **Phase 5 (multiplayer): done**, merged to `dev`.
- **Phase 6 (UI polish and game feel): done**, merged to `main` (plus a follow-up fix: House rules always visible, themed scrollbars, seat placement).
- **Phase 7 (deploy): done**, merged to `main`. It first shipped as two hosts (Cloudflare Pages + Render with a deploy script).
- **Fix: one Render service** (`fix/render-deployment`), merged to `main`. The server also serves `apps/web/dist`, Render auto-deploys `main`, and the Cloudflare pieces are gone (`scripts/deploy.sh`, `.env.deploy.example`, `_headers`). 199 tests pass, including the new static-serving tests.
- **Fix: mobile polish** on `fix/mobile-polish` (PR to `main`), not yet committed: the Home fan fits a 360 px phone, safe-area padding, solid disabled buttons and sticky bars, tighter table piles, seats and buttons on phones, and a ≤ 3 Show limit.
- **Issue #37** on `feat/lounge-invites-coldstart` (PR to `main`), not yet committed:
  - A first-turn matching drop against the start card (engine, bots and UI).
  - A refresh resumes a solo match, and online resume is more robust.
  - The lounge theme, plus a VIP Lounge table option.
  - `?room=` invites and a Copy invite link button.
  - Cold-start UX: the /health ping, a status dot, and the waking text with Play vs bots.
  - A "Picked-up cards" host rule (`showPickups`, default Hidden).
  - Checks: 220 tests, typecheck, lint, format, build and the networked smoke all pass. The sim still ranks Hard > Medium > Easy.
  - Suited runs (in the issue's title) were left out on purpose and need their own issue.
- **Issue #36 (emoji reactions)** on `feat/emoji-reactions` (PR to `main`), not yet committed. Checks: 227 tests, typecheck, lint, format, build and the networked smoke all pass. Not yet checked by eye in a browser (two tabs at 360 px and desktop).
- **Shuffle/deal animations and landscape mode** on `feat/deal-shuffle-landscape` (PR to `main`), not yet committed: the deal animation (one card at a time round the table, slowed down) with a matching first-turn wait (server and solo), the mid-round reshuffle riffle, the landscape table layout and the Auto/Portrait/Landscape preference. Checks before the slow-down: 232 tests, typecheck, lint, format, build and the networked smoke passed; the slower per-card deal hasn't been run through them yet. Layouts checked in headless Chrome at 360×740, 390×844, 740×360 and 844×390. Still to try on real phones: the orientation lock (Android) and the hint (iPhone).
- **Issue #41 (ghost seat after Back to the lobby)**: done, merged to `main`. `Room.backToLobby()` frees the seats of players whose hold ran out mid-match.
- **Issue #43 (one seat per socket)**: done, merged to `main`. `sit()` in `socket.ts` puts the socket's previous seat offline.
- **Issues #44 and #42**: done, merged to `main` (rule keys checked with `Object.hasOwn`; sfc32 RNG seeded from crypto online).
- **Issues #45 and #46** on `chore/turnkey-and-rules-examples` (PR to `main`), not yet committed, one commit each:
  - #45: `turnKey()` lives in `protocol/src/room.ts`, shared by `Room` and `solo.ts`. `RoomManager` spreads the room events and only wraps `onClose`.
  - #46: How to play (`screens/RulesModal.tsx`) shows example cards under each rule, with captions and joining words ("then", "or", "vs"). New `RulesModal.test.tsx`.
  - Checks: 237 tests, typecheck, lint and format pass. Not yet checked by eye at 360 px and desktop (the browser tool couldn't reach the dev server).
- **CI** on `chore/ci` (PR to `main`), not yet committed: `.github/workflows/ci.yml` and `autoDeployTrigger: checksPass` in `render.yaml`. Left out on purpose: the networked smoke (needs a running server), `npm run sim` (it doesn't assert the ranking) and a blocking `npm audit`. After merging, require the `check` job in `main`'s branch protection.
- **Issues #34 and #32** on `feat/rematch-and-hint` (PR to `main`), not yet committed, one commit each:
  - #34: online **Play again** (`game:rematch`, `Room.rematch()`, `RoomView.matchNumber`), with a `Room.test.ts` case (host only, only after the match, scores reset, seats and stand-ins kept). The event is `game:rematch`, not the issue's `room:rematch`, to sit with `game:start` / `game:backToLobby`.
  - #32: the solo **Hint** button (`soloHint`, `hintText`, `hintsUsed`), with tests in `solo.test.ts` and `storage.test.ts`. A draw hint is written out ("Hint: take 7♠ from the open pile") rather than lighting up the pile.
  - Checks: 240 tests, typecheck, lint, format and build pass. Not yet checked by eye at 360 px (the Hint button adds a fourth item to the hand's button row) or with the networked smoke.
- **Issues #33 and #35** on `feat/sound-and-pwa` (PR to `main`), not yet committed, one commit each:
  - #33: sound and haptics (`LogCue`, `game/sound.ts`, `useGameFeedback`, `Prefs.sound`, `SoundToggle`). Replaces the closed PR #51 and fixes what its review found.
  - #35: manifest, icons, the build-time service worker and the offline message. No new dependency (the issue suggested `vite-plugin-pwa`, which pulls in Workbox).
  - Checks: 245 tests, typecheck, lint, format and build pass, plus the headless Chrome offline and update checks. Not yet heard on a real phone, installed on Android or iOS, or checked by eye at 360 px (the header gains a speaker button).
- **Hint overflow fix and issue #53** on `feat/round-scores` (PR to `main`), not yet committed, one commit each:
  - Fix: the solo Hint button pushed Show off a ~400 px screen. It's now an icon, and the idle Drop label is "Drop" on phones.
  - #53: round-by-round scores (engine `roundHistory`, `scoreHistory`, `ScoreHistory` in Scores and at match end).
  - Checks: 249 tests, typecheck, lint, format, build and the bot sim (Hard > Medium > Easy) pass. Headless Chrome at 360×740 and 412×915: Show is fully visible, the Scores sheet scrolls sideways, and a 20-round match opens on its last rounds with re-entry marks. Not yet checked on a real phone or in the desktop drawer.
  - Follow-ups on the same branch: the table replaced the Scores progress bars, and the solo Hint button is switched off (`hint` prop commented out in `Table.tsx`).
  - The empty `fix/hint-button-overflow` branch can be deleted.
- **Docs** on `docs` (PR to `main`), not yet committed: a new `README.md` and `docs/` (index, game rules, architecture, multiplayer, bot algorithm, development, deployment, design system). Links checked; no code changes.
- **Emerald Royale redesign** on `feat/emerald-royale` (PR to `main`), not yet committed: palette, 12 avatars (solo and online), 3 card backs, the match-end winner screen, and Home/Lobby polish. Checks: 259 tests, typecheck, lint, format and build pass; preview and Home checked in headless Chrome. Not yet checked by eye: the table, lobby and match end at 360 px and in landscape, two-tab online play, or the networked smoke.
- **Tied Show rule** on `fix/tied-show` (PR to `main`), not yet committed: `tiedShowContinues`, the "It's a tie" pop-up and the Moves line. Hard bots still count a tie as a Bad Show risk when the rule is on.
- **Code-scanning fixes** on `fix/code-scanning` (PR to `main`), not yet committed: alerts #2 (resume stalled bots), #4 (rooms per address), #6 and #7 (wrong-code limit, crypto room codes). Alert #1 was already fixed by issue #43. After the deploy, check that a faked `cf-connecting-ip` doesn't dodge the limit and that two networks don't share one.
- **Nine UI/UX improvements** in three PRs (part of issue #55): hand feedback (#64), help for new players (#65, #66), smoother online play.
  - Part 1 on `feat/hand-feedback` (PR to `main`): "New" and matching-card badges, the reason Show is off, and the "You're out" wording. On phones the Drop button drops "· no draw", which pushed Show off a 360 px screen. Checks: 276 tests, typecheck, lint, format and build pass; looked at in headless Chrome at 360×740, 844×390 and 1280×800.
  - Part 2 on `feat/new-player-help` (PR to `main`): How to play in the lobby and at the table, Bad Show names, first-game tips. Checked in headless Chrome at 360×740, 844×390 and 1280×800. Not checked by eye: the Show tip and the Bad Show wording.
  - Part 3 on `feat/smoother-online` (PR to `main`): Ready between rounds (#69), pending moves (#67), and round-result rows that no longer clip a second row of cards. Checked with two headless Chrome players (delayed and refused moves) at 360×740, plus the networked smoke. Not checked: landscape, desktop and real phones.
- **Issues #54 and #55** on `feat/turn-state-and-a11y` (PR to `main`): see "Turn state and accessibility" above. Found with axe-core and keyboard play in headless Chrome.
- **Next:** create the Render Blueprint after the merge, then smoke against the live URL, a check on two real devices and a Lighthouse pass. (`dev` is retired.)
