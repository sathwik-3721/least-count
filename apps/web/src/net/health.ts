import { useSyncExternalStore } from 'react';

/**
 * The game server's address. In development Vite proxies /socket.io and /health to the local
 * server, and in production the server serves this page, so the default (this page's origin)
 * works everywhere.
 */
export const SERVER_URL: string | undefined = import.meta.env.VITE_SERVER_URL || undefined;

/**
 * The free host sleeps when idle and takes 30–60 s to wake. The home screen pings /health as soon
 * as it opens, so the server is usually awake by the time someone taps "Play with friends".
 *
 * - `waking`: the ping is still waiting (a sleeping server holds it until it's up).
 * - `online`: the server answered.
 * - `offline`: the ping failed; it retries every few seconds for about a minute.
 */
export type ServerStatus = 'waking' | 'online' | 'offline';

const RETRY_MS = 5_000;
const MAX_RETRIES = 12;
/** Longer than the host's worst wake-up time. */
const TIMEOUT_MS = 90_000;

let status: ServerStatus = 'waking';
let started = false;
let failures = 0;
const listeners = new Set<() => void>();

function setStatus(next: ServerStatus) {
  if (next === status) return;
  status = next;
  for (const listener of listeners) listener();
}

async function ping() {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${SERVER_URL ?? ''}/health`, {
      cache: 'no-store',
      signal: abort.signal,
    });
    // Check the body, not just the status: a dev server's SPA fallback answers 200 with HTML.
    const body = (await res.json()) as { ok?: unknown };
    if (res.ok && body.ok === true) {
      setStatus('online');
      return;
    }
    throw new Error('Unexpected /health answer');
  } catch {
    setStatus('offline');
    // Give up after a while, so offline solo play doesn't keep pinging; the socket retries anyway.
    if (++failures < MAX_RETRIES) setTimeout(() => void ping(), RETRY_MS);
  } finally {
    clearTimeout(timer);
  }
}

/** Starts waking the server, once per page load. Safe to call from any number of screens. */
export function wakeServer() {
  if (started) return;
  started = true;
  void ping();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The latest /health result. Call `wakeServer()` somewhere first, or it stays `waking`. */
export function useServerStatus(): ServerStatus {
  return useSyncExternalStore(
    subscribe,
    () => status,
    () => status,
  );
}
