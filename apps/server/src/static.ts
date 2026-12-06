import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

/** What we serve, and how. Anything else is a 404. */
const TYPES: Record<string, { type: string; text: boolean }> = {
  '.html': { type: 'text/html; charset=utf-8', text: true },
  '.js': { type: 'text/javascript; charset=utf-8', text: true },
  '.css': { type: 'text/css; charset=utf-8', text: true },
  '.svg': { type: 'image/svg+xml', text: true },
  '.json': { type: 'application/json; charset=utf-8', text: true },
  '.webmanifest': { type: 'application/manifest+json', text: true },
  '.txt': { type: 'text/plain; charset=utf-8', text: true },
  '.woff2': { type: 'font/woff2', text: false },
  '.woff': { type: 'font/woff', text: false },
  '.png': { type: 'image/png', text: false },
  '.ico': { type: 'image/x-icon', text: false },
};

/** Vite's hashed build files never change, so browsers may keep them for a year. */
const IMMUTABLE = 'public, max-age=31536000, immutable';
/** Everything else (index.html, favicon) is checked on every visit, so a deploy shows at once. */
const REVALIDATE = 'no-cache';

interface Entry {
  body: Buffer;
  /** Gzipped copy, for text types only. */
  gzipped: Buffer | null;
  type: string;
}

/**
 * Serves the built web app (`apps/web/dist`) from the game server, so one service hosts both.
 * Built-ins only. Files are read once and kept in memory, along with a gzipped copy of text
 * files: the build never changes while the process runs, and the whole app is a few MB.
 *
 * Routing in the app is hash-based (`#/join/CODE`), so there's no fallback to index.html:
 * a path that isn't a file is a 404.
 */
export function serveStatic(rootDir: string) {
  const root = resolve(rootDir);
  const cache = new Map<string, Entry>();

  async function load(file: string): Promise<Entry | null> {
    const cached = cache.get(file);
    if (cached) return cached;
    const kind = TYPES[extname(file).toLowerCase()];
    if (!kind) return null;
    try {
      if (!(await stat(file)).isFile()) return null;
      const body = await readFile(file);
      const entry: Entry = { body, gzipped: kind.text ? gzipSync(body) : null, type: kind.type };
      cache.set(file, entry);
      return entry;
    } catch {
      return null;
    }
  }

  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { allow: 'GET, HEAD' }).end();
      return;
    }

    let pathname: string;
    try {
      pathname = decodeURIComponent((req.url ?? '/').split('?')[0]!.split('#')[0]!);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (pathname.includes('\0')) {
      res.writeHead(400).end();
      return;
    }
    if (pathname === '/') pathname = '/index.html';

    // join() folds any `..`; anything that ends up outside the root is refused.
    const file = join(root, pathname);
    if (!file.startsWith(root + sep)) {
      res.writeHead(404).end();
      return;
    }

    const entry = await load(file);
    if (!entry) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
      return;
    }

    const gzip = entry.gzipped !== null && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const body = gzip ? entry.gzipped! : entry.body;
    res.writeHead(200, {
      'content-type': entry.type,
      'content-length': body.length,
      'cache-control': pathname.startsWith('/assets/') ? IMMUTABLE : REVALIDATE,
      'x-content-type-options': 'nosniff',
      ...(entry.gzipped ? { vary: 'Accept-Encoding' } : {}),
      ...(gzip ? { 'content-encoding': 'gzip' } : {}),
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  };
}
