# Least Count

A web version of the Indian card game Least Count: play against bots in the browser, or with friends online.

It's one Node service: the Socket.io game server also serves the built React app, deployed on Render.

## Develop

Needs Node 20 or later.

```sh
npm install
npm run dev     # web on http://localhost:5173, server on :3001
npm test
```

To run the production build locally, as one server:

```sh
npm run build -w @least-count/web -w @least-count/server
PORT=3002 npm start -w @least-count/server    # open http://localhost:3002
```

## Deploy (Render)

**Once:** on render.com, New → **Blueprint** → connect GitHub and pick this repo, branch `main` → **Apply**. Render reads `render.yaml` and creates the `least-count-server` service. The site is at the service's `onrender.com` URL.

**After that:** every merge to `main` deploys by itself. To check a deploy:

```sh
curl https://<your-service>.onrender.com/health
npm run smoke -w @least-count/server https://<your-service>.onrender.com   # plays a full online match
```

The free service sleeps after about 15 minutes without visitors. The next visit takes 30 to 60 seconds to wake it.
