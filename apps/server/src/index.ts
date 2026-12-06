import { createApp } from './app';

const port = Number(process.env.PORT ?? 3001);
const corsOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(',');

const { http } = createApp({ corsOrigins });

http.listen(port, () => {
  console.log(`[server] listening on http://localhost:${port}`);
});
