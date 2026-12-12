// The service worker: the app opens from the cache, so solo play starts at once and works
// offline, even while the game server sleeps. Online play still needs the network.
//
// vite.config.ts fills in the two placeholders at build time: every built file, and a version
// that changes with them. A deploy therefore changes this file; the browser installs the new
// worker in the background and the next visit runs the new app (update on next visit).
const FILES = self.__PRECACHE__;
const CACHE = `least-count-${self.__VERSION__}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('least-count-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // The page itself (invites are `/?room=CODE`) comes from the cache.
  const path = request.mode === 'navigate' && url.pathname === '/' ? '/index.html' : url.pathname;
  // Only built files: Socket.io, /health and anything else go to the network untouched.
  if (!FILES.includes(path)) return;
  event.respondWith(caches.match(path).then((cached) => cached ?? fetch(request)));
});
