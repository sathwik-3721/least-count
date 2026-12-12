# Deployment

Production is **one Render free web service** (`render.yaml`: `least-count-server`, Singapore region). It runs the game server **and serves the built web app** from the same origin, so there's no CORS setup and no build-time server URL.

## First-time setup

On render.com: **New → Blueprint** → connect GitHub and pick this repo, branch `main` → **Apply**. Render reads `render.yaml` and creates the service. The site is at the service's `onrender.com` URL.

Later edits to `render.yaml` on `main` sync by themselves.

## How a deploy happens

1. A PR is merged to `main`.
2. GitHub Actions runs CI on the merge commit (see [development.md](development.md#ci)).
3. `autoDeployTrigger: checksPass` makes Render deploy **only after the commit's checks pass**. If a check fails, or a commit has no checks, there's no deploy.
4. Render builds with `npm ci && npm run build -w @least-count/web -w @least-count/server` and starts `npm start -w @least-count/server`, with `/health` as the health check.

`main` is protected: PRs need the CI `check` job to pass (no approval needed), and the rule applies to admins too.

**Node version:** `NODE_VERSION` in `render.yaml` (22) must match `.nvmrc`, which CI reads. Change both together.

## Checking a deploy

```sh
curl https://<your-service>.onrender.com/health
npm run smoke -w @least-count/server https://<your-service>.onrender.com   # plays a full online match
```

## Free-tier sleep (cold starts)

The service sleeps after about 15 minutes without visitors. The next visit waits 30–60 seconds while it wakes, and open rooms are lost.

The app softens this:

- **Installed or returning visitors** open the app instantly from the service worker cache. Solo play works right away, even while the server sleeps.
- Home sends one silent `GET /health` on load to start waking the server, retrying for about a minute, and shows a labelled status dot.
- While the server is waking, the online screen says "Waking up game server (~30s)…" and offers **Play vs bots while waiting**.
- When the device is offline, it says so instead.

## Static serving (`apps/server/src/static.ts`)

- Built-ins only. Files are read once and kept in memory, and text is gzipped once.
- GET and HEAD only, and paths can't escape the build folder.
- `/assets/*` (hashed by Vite) is cached for a year (`immutable`). Everything else, including `index.html`, `sw.js` and the manifest, is `no-cache`.
- There's no SPA fallback, because routing is hash-based. `/health` and `/socket.io/*` are handled before static files.

## Installable app and the service worker

- `apps/web/public/manifest.webmanifest` and `public/icons/` make the app installable (Android, desktop, and iOS "Add to Home Screen").
- `apps/web/sw.js` is the service worker. At build time, a small plugin in `apps/web/vite.config.ts` fills in every built file and a version hashed from their contents.
- It precaches the whole app and serves the page and built files cache-first. Socket.io, `/health` and anything else go to the network.
- **Updates:** each deploy changes `/sw.js`, which is served `no-cache`. The browser installs the new worker in the background, the old cache is deleted, and the **next visit** runs the new version.
- It's registered only in production builds (`main.tsx`), so `npm run dev` never has a worker.

**If users seem stuck on an old version:** check that `/sw.js` changed in the new deploy and is served with `cache-control: no-cache`. In Chrome DevTools, Application → Service workers shows which version is active.

## Running the production build locally

```sh
npm run build -w @least-count/web -w @least-count/server
PORT=3002 npm start -w @least-count/server    # http://localhost:3002
```

## Hosting the web app separately (optional)

Not used today, but supported: build the web app with `VITE_SERVER_URL=https://<server>` and set `CORS_ORIGINS` on the server to the web app's origin.
