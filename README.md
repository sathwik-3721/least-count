# Least Count

A web version of the Indian card game Least Count: play against bots in the browser, or with friends online.

- **Web:** Vite + React, deployed to Cloudflare Pages.
- **Game server:** Node + Socket.io, deployed to Render.

## Develop

Needs Node 20 or later.

```sh
npm install
npm run dev     # web on http://localhost:5173, server on :3001
npm test
```

## Deploy

### One-time setup

1. **Render (game server):** in the Render dashboard, New → **Blueprint** → pick this repo. It reads `render.yaml`.
   - When it's live, note the URL (e.g. `https://least-count-server.onrender.com`) and check that `/health` returns `{"ok":true,...}`.
   - Settings → **Deploy Hook**: copy that URL. It's a secret.
2. **Cloudflare Pages (web):**
   ```sh
   npx wrangler login
   npx wrangler pages project create least-count --production-branch main
   ```
   The site will be `https://least-count.pages.dev`.
3. **Back on Render:** Environment → set `CORS_ORIGINS` to `https://least-count.pages.dev`.
4. **Locally:** copy `.env.deploy.example` to `.env.deploy` and fill in `SERVER_URL`, `RENDER_DEPLOY_HOOK` and `PAGES_PROJECT`. This file is git-ignored.

### Each deploy

From an up-to-date, clean `main`:

```sh
npm run deploy              # checks, then server, then web
npm run deploy -- --smoke   # also plays a full online match against production
npm run deploy -- web       # only the web app (or: server)
```

The free Render server sleeps after about 15 minutes without players. The next visit wakes it in 30 to 60 seconds, and the online screen says so. Solo play doesn't need the server.
