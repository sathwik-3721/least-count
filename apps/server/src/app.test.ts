import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, type App } from './app';

let app: App | undefined;

afterEach(async () => {
  await new Promise<void>((resolve) => {
    if (!app) return resolve();
    app.io.close(() => resolve());
  });
  app = undefined;
});

describe('server app', () => {
  it('answers the health check', async () => {
    app = createApp({ corsOrigins: [] });
    await new Promise<void>((resolve) => app!.http.listen(0, resolve));
    const { port } = app.http.address() as AddressInfo;

    const res = await fetch(`http://localhost:${port}/health`);

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
  });

  it('serves the web app next to the health check and Socket.io', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lc-app-'));
    await writeFile(join(dir, 'index.html'), '<!doctype html><title>Least Count</title>');
    try {
      app = createApp({ corsOrigins: [], staticDir: dir });
      await new Promise<void>((resolve) => app!.http.listen(0, resolve));
      const { port } = app.http.address() as AddressInfo;

      const page = await fetch(`http://localhost:${port}/`);
      expect(page.status).toBe(200);
      expect(await page.text()).toContain('Least Count');

      const health = await fetch(`http://localhost:${port}/health`);
      expect(await health.json()).toMatchObject({ ok: true });

      // Socket.io still owns its path: its polling handshake answers, not our 404.
      const socket = await fetch(`http://localhost:${port}/socket.io/?EIO=4&transport=polling`);
      expect(socket.status).toBe(200);
      expect(await socket.text()).toContain('"sid"');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
