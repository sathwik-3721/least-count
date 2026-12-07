import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
