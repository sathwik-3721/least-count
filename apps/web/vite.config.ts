import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Builds `sw.js` (the offline cache) with every file of this build listed in it, and a version
 * hashed from their contents, so each deploy ships a changed worker that browsers pick up.
 */
function serviceWorker(): Plugin {
  return {
    name: 'least-count-service-worker',
    apply: 'build',
    // After Vite's own output (index.html included) is in the bundle.
    enforce: 'post',
    generateBundle(_options, bundle) {
      const hash = createHash('sha256');
      const files: string[] = [];
      for (const [name, item] of Object.entries(bundle)) {
        files.push(`/${name}`);
        hash.update(name).update(item.type === 'chunk' ? item.code : item.source);
      }
      // public/ is copied as-is and isn't in the bundle.
      const publicDir = 'public';
      for (const name of readdirSync(publicDir, { recursive: true, encoding: 'utf8' })) {
        const path = join(publicDir, name);
        if (!statSync(path).isFile()) continue;
        files.push(`/${name.replaceAll('\\', '/')}`);
        hash.update(name).update(readFileSync(path));
      }
      files.sort();
      const source = readFileSync('sw.js', 'utf8')
        .replace('self.__PRECACHE__', JSON.stringify(files))
        .replace('self.__VERSION__', JSON.stringify(hash.digest('hex').slice(0, 12)));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  server: {
    port: 5173,
    // The browser talks to the game server through the dev server, so it works from any device
    // that can reach this page (run `npm run dev -w @least-count/web -- --host` to allow that).
    proxy: {
      '/socket.io': { target: 'http://localhost:3001', ws: true },
      // The home screen pings this to wake the (possibly sleeping) server early.
      '/health': { target: 'http://localhost:3001' },
    },
  },
});
