import type { AddressInfo } from 'node:net';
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
});
