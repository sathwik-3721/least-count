import { createServer, type Server as HttpServer } from 'node:http';
import { Server as IoServer } from 'socket.io';
import { ENGINE_VERSION } from '@least-count/engine';
import { attachRooms, type GameServer, type RoomServerOptions } from './rooms/socket';
import type { RoomManager } from './rooms/RoomManager';
import { serveStatic } from './static';

export interface AppOptions extends RoomServerOptions {
  /** Origins allowed to open a Socket.io connection (the Vite dev server by default). */
  corsOrigins: string[];
  /** The built web app (`apps/web/dist`), served from `/`. Leave out to serve only the API. */
  staticDir?: string | undefined;
}

export interface App {
  http: HttpServer;
  io: GameServer;
  rooms: RoomManager;
}

/** Builds the HTTP + Socket.io server without listening, so tests can start it on a random port. */
export function createApp({ corsOrigins, staticDir, ...roomOptions }: AppOptions): App {
  const web = staticDir ? serveStatic(staticDir) : null;
  // Socket.io answers /socket.io/* itself before this handler runs.
  const http = createServer((req, res) => {
    if (req.url === '/health') {
      // Readable cross-origin too, so a separately hosted web app can wake the server with it.
      res.writeHead(200, {
        'content-type': 'application/json',
        'cache-control': 'no-store',
        'access-control-allow-origin': '*',
      });
      res.end(JSON.stringify({ ok: true, engine: ENGINE_VERSION, rooms: rooms.size }));
      return;
    }
    if (web) {
      void web(req, res);
      return;
    }
    res.writeHead(404).end();
  });

  const io: GameServer = new IoServer(http, {
    cors: { origin: corsOrigins },
    // Small JSON messages only; refuse anything large.
    maxHttpBufferSize: 16_000,
  });
  // Declared after the request handler, which only runs once the server is listening.
  const rooms = attachRooms(io, roomOptions);

  return { http, io, rooms };
}
