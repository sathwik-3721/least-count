import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app';

const port = Number(process.env.PORT ?? 3001);
const corsOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(',');

// The built web app. The same relative path works from src/ (tsx) and from dist/ (the build).
const webDist = process.env.WEB_DIST ?? fileURLToPath(new URL('../../web/dist/', import.meta.url));
// Serve it only once it's been built, so `npm run dev` (Vite on :5173) is unaffected.
const staticDir = existsSync(join(webDist, 'index.html')) ? webDist : undefined;

const { http } = createApp({ corsOrigins, staticDir });

http.listen(port, () => {
  console.log(`[server] listening on http://localhost:${port}`);
  console.log(
    staticDir
      ? `[server] serving the web app from ${staticDir}`
      : '[server] API only (no web build found)',
  );
});
