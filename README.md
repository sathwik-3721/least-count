# Least Count

A web version of the Indian card game **Least Count**. Play against bots in your browser (even offline), or with friends online in real time.

Get your hand total as low as you can, then call **Show**. Lowest hand wins the round; reach the elimination score and you're out. Full rules: [docs/game-rules.md](docs/game-rules.md).

## Features

- **Solo play** against 1–7 bots at three levels (Easy, Medium, Hard). It runs entirely in the browser, and a refresh resumes your match.
- **Online rooms** for 2–8 players, people and bots mixed:
  - a 5-letter room code or a `?room=` invite link
  - reconnects hold your seat for 60 s, then a bot stands in
  - the host can rematch with the same seats and rules
- **House rules:** Show limit, elimination score, cards dealt, face-card values, Bad Show penalty, Open Joker scope, re-entry, turn timer, and hidden or shown pickups.
- **Game feel:** shuffle and deal animations, drag-to-drop cards, sounds and phone vibration, emoji reactions, and a round-by-round score table.
- **Works anywhere:**
  - portrait and landscape phone layouts, and desktop
  - installable as an app
  - solo play works offline
- **Accessible:** contrast-tested colors (WCAG AA), no meaning carried by color alone, keyboard and screen-reader support, and reduced-motion support.

## Quick start

You need Node 20 or later.

```sh
npm install
npm run dev      # web on http://localhost:5173, game server on :3001
npm test
```

| Task | Command |
|---|---|
| Typecheck / lint / format | `npm run typecheck` / `npm run lint` / `npm run format` |
| Production build, locally | `npm run build -w @least-count/web -w @least-count/server`, then `PORT=3002 npm start -w @least-count/server` |
| Bot simulation | `npm run sim -w @least-count/engine` |
| Networked smoke test | `npm run smoke -w @least-count/server [url]` (with a server running) |

More: [docs/development.md](docs/development.md).

## How it's built

A TypeScript monorepo with npm workspaces:

```
packages/engine    Pure, deterministic game engine: rules, scoring and bots
packages/protocol  Socket.io message types, room constants and the move log
apps/server        Node + Socket.io rooms; also serves the built web app
apps/web           Vite + React 19 + Tailwind v4 + Motion
```

- **One engine for everything.** The server, solo play and bots all use the same rules code.
- **The server is authoritative.** Clients only ever receive their own view of the game, never other hands or the deck order.

More: [docs/architecture.md](docs/architecture.md).

## Deploy

One Render free web service runs the game server and serves the web app (`render.yaml`). Merging to `main` deploys once CI passes. Setup and details: [docs/deployment.md](docs/deployment.md).

```sh
curl https://<your-service>.onrender.com/health
npm run smoke -w @least-count/server https://<your-service>.onrender.com
```

The free service sleeps after about 15 minutes idle. The next visit takes 30–60 s to wake it, but returning visitors can play solo straight away from the app cache.

## Docs

| | |
|---|---|
| [Game rules](docs/game-rules.md) | Card values, Show, scoring, house rules |
| [Architecture](docs/architecture.md) | Packages, data flow, principles |
| [Multiplayer](docs/multiplayer.md) | Rooms, reconnects, Socket.io events |
| [Bot algorithm](docs/bot-algorithm.md) | How the bots decide |
| [Development](docs/development.md) | Setup, testing, conventions, CI |
| [Deployment](docs/deployment.md) | Render, cold starts, service worker |
| [Design system](docs/design-system.md) | Tokens, components, accessibility |

## Contributing

Branch from `main` (`feat/…`, `fix/…`, `chore/…`, `docs/…`) and open a PR to `main` with a title starting with `feat:`, `fix:`, `chore:` or `docs:`. CI (format, lint, typecheck, tests, build) must pass before merging. See [docs/development.md](docs/development.md#git-workflow).
