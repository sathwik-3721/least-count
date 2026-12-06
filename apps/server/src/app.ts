import { createServer, type Server as HttpServer } from 'node:http';
import { Server as IoServer } from 'socket.io';
import { ENGINE_VERSION } from '@least-count/engine';

export interface AppOptions {
  /** Origins allowed to open a Socket.io connection (the Vite dev server by default). */
  corsOrigins: string[];
}

export interface App {
  http: HttpServer;
  io: IoServer;
}

/**
 * Builds the HTTP + Socket.io server without listening, so tests can start it on a random port.
 * Phase 5 (feat/multiplayer) adds the room manager and game events here.
 */
export function createApp({ corsOrigins }: AppOptions): App {
  const http = createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, engine: ENGINE_VERSION }));
      return;
    }
    res.writeHead(404).end();
  });

  const io = new IoServer(http, { cors: { origin: corsOrigins } });

  return { http, io };
}
