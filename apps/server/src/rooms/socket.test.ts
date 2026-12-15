import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import type {
  Ack,
  ClientToServerEvents,
  RoomView,
  ServerToClientEvents,
} from '@least-count/protocol';
import { createApp, type App } from '../app';
import { systemClock } from './clock';
import { MAX_ROOMS_PER_IP } from './RoomManager';
import { MAX_WRONG_CODES, WRONG_CODE_WINDOW_MS } from './socket';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

let app: App;
let url: string;
/** Moves the server's clock forward. */
let skippedMs = 0;
const clients: Client[] = [];

beforeEach(async () => {
  skippedMs = 0;
  app = createApp({
    corsOrigins: [],
    clock: { ...systemClock, now: () => Date.now() + skippedMs },
  });
  await new Promise<void>((resolve) => app.http.listen(0, resolve));
  url = `http://localhost:${(app.http.address() as AddressInfo).port}`;
});

afterEach(async () => {
  for (const c of clients.splice(0)) c.disconnect();
  app.rooms.closeAll();
  await new Promise<void>((resolve) => app.io.close(() => resolve()));
});

/** A connected client that remembers the last room state it was sent. */
async function client(ip?: string) {
  const socket: Client = connect(url, {
    transports: ['websocket'],
    forceNew: true,
    ...(ip ? { extraHeaders: { 'cf-connecting-ip': ip } } : {}),
  });
  clients.push(socket);
  const state: {
    room: RoomView | null;
    removed: string | null;
    reactions: { playerId: string; emoji: string }[];
  } = { room: null, removed: null, reactions: [] };
  socket.on('room:state', (room) => (state.room = room));
  socket.on('room:reaction', (reaction) => state.reactions.push(reaction));
  socket.on('room:removed', ({ reason }) => (state.removed = reason));
  await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
  return { socket, state };
}

/** Waits until `check` passes on a client's latest state. */
async function until(check: () => boolean, ms = 2_000) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) throw new Error('Timed out waiting for room state');
    await new Promise((r) => setTimeout(r, 10));
  }
}

function ok<T extends object>(result: Ack<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result;
}

const token = (n: number) => `test-token-${n}`.padEnd(20, '0');

describe('rooms over Socket.io', () => {
  it('three players create, join, configure and play, and a refresh keeps the seat', async () => {
    const a = await client();
    const b = await client();
    const c = await client();

    const { code } = ok(
      await a.socket.emitWithAck('room:create', { name: 'Asha', token: token(1) }),
    );
    ok(
      await b.socket.emitWithAck('room:join', {
        code: code.toLowerCase(),
        name: 'Ravi',
        token: token(2),
      }),
    );
    ok(await c.socket.emitWithAck('room:join', { code, name: 'Padma', token: token(3) }));
    await until(() => a.state.room?.seats.length === 3);

    // Only the host changes rules.
    const refused = await b.socket.emitWithAck('room:update', { config: { showLimit: 10 } });
    expect(refused).toEqual({ ok: false, error: 'Only the host can do that' });
    ok(
      await a.socket.emitWithAck('room:update', { config: { showLimit: 10, turnTimerSeconds: 0 } }),
    );
    await until(() => c.state.room?.config.showLimit === 10);

    ok(await a.socket.emitWithAck('game:start'));
    await until(() => b.state.room?.game !== null && b.state.room?.game !== undefined);

    // Asha (seat 1) plays first: drop a card, then draw.
    const hostGame = a.state.room!.game!;
    expect(hostGame.currentPlayerId).toBe(a.state.room!.you);
    const card = hostGame.hand[0]!;
    ok(await a.socket.emitWithAck('game:action', { type: 'DROP', cardIds: [card.id] }));
    const drop = a.state.room!.game!;
    if (drop.phase === 'AWAITING_DRAW') {
      ok(await a.socket.emitWithAck('game:action', { type: 'DRAW', source: 'closed' }));
    }
    await until(() => b.state.room?.game?.currentPlayerId === b.state.room?.you);

    // Out-of-turn moves are refused.
    const outOfTurn = await c.socket.emitWithAck('game:action', { type: 'SHOW' });
    expect(outOfTurn.ok).toBe(false);

    // Ravi "refreshes": a new connection resumes the same seat and hand.
    const ravi = b.state.room!;
    b.socket.disconnect();
    await until(() => a.state.room?.seats[1]?.connected === false);
    const b2 = await client();
    ok(await b2.socket.emitWithAck('room:resume', { code, token: token(2) }));
    await until(() => b2.state.room !== null);
    expect(b2.state.room!.you).toBe(ravi.you);
    expect(b2.state.room!.game!.hand).toEqual(ravi.game!.hand);
    await until(() => a.state.room?.seats[1]?.connected === true);

    // Nobody's view ever holds another player's cards.
    const others = [...a.state.room!.game!.hand, ...c.state.room!.game!.hand].map((x) => x.id);
    const raviJson = JSON.stringify(b2.state.room);
    for (const id of others) expect(raviJson).not.toContain(`"${id}"`);
  });

  it('rejects bad input without crashing', async () => {
    const a = await client();
    expect(
      await a.socket.emitWithAck('room:join', { code: 'ZZZZZ', name: 'X', token: token(1) }),
    ).toEqual({
      ok: false,
      error: 'No room with that code. Check it and try again',
    });
    expect((await a.socket.emitWithAck('room:create', { name: 'X', token: 'short' })).ok).toBe(
      false,
    );
    expect((await a.socket.emitWithAck('game:action', { type: 'SHOW' })).ok).toBe(false);
    // @ts-expect-error: a hostile client can send anything
    expect((await a.socket.emitWithAck('room:create', null)).ok).toBe(false);
    const { code } = ok(await a.socket.emitWithAck('room:create', { name: 'X', token: token(1) }));
    // @ts-expect-error: unknown move
    expect((await a.socket.emitWithAck('game:action', { type: 'CHEAT' })).ok).toBe(false);
    expect(code).toHaveLength(5);
  });

  it('tells a kicked player, and a tab that lost its seat to a duplicate', async () => {
    const a = await client();
    const b = await client();
    const { code } = ok(await a.socket.emitWithAck('room:create', { name: 'A', token: token(1) }));
    ok(await b.socket.emitWithAck('room:join', { code, name: 'B', token: token(2) }));
    await until(() => a.state.room?.seats.length === 2);

    // A duplicated tab shares the token: it takes the seat over.
    const dup = await client();
    ok(await dup.socket.emitWithAck('room:join', { code, name: 'B', token: token(2) }));
    await until(() => b.state.removed === 'replaced');

    ok(await a.socket.emitWithAck('room:kick', { playerId: dup.state.room!.you }));
    await until(() => dup.state.removed === 'kicked');
    await until(() => a.state.room?.seats.length === 1);
  });

  it('keeps one seat per socket: taking a second seat puts the first offline', async () => {
    const a = await client();
    const b = await client();
    const { code } = ok(await a.socket.emitWithAck('room:create', { name: 'A', token: token(1) }));
    ok(await b.socket.emitWithAck('room:join', { code, name: 'B', token: token(2) }));
    ok(await b.socket.emitWithAck('room:join', { code, name: 'C', token: token(3) }));
    const connected = () => a.state.room?.seats.map((s) => s.connected).join();
    await until(() => connected() === 'true,false,true');

    b.socket.disconnect();
    await until(() => a.state.room?.seats.every((s) => s.connected === (s.name === 'A')) ?? false);
  });

  it('sends reactions to everyone at the table, and nowhere else', async () => {
    const a = await client();
    const b = await client();
    const outsider = await client();
    const { code } = ok(await a.socket.emitWithAck('room:create', { name: 'A', token: token(1) }));
    ok(await b.socket.emitWithAck('room:join', { code, name: 'B', token: token(2) }));
    // Someone at another table, and someone connected but in no room at all.
    ok(await outsider.socket.emitWithAck('room:create', { name: 'C', token: token(3) }));
    const idle = await client();
    ok(await a.socket.emitWithAck('room:update', { config: { turnTimerSeconds: 0 } }));
    ok(await a.socket.emitWithAck('game:start'));
    await until(() => b.state.room?.status === 'playing');

    ok(await b.socket.emitWithAck('room:react', { emoji: '👏' }));
    const expected = [{ playerId: b.state.room!.you, emoji: '👏' }];
    await until(() => a.state.reactions.length === 1 && b.state.reactions.length === 1);
    expect(a.state.reactions).toEqual(expected);
    expect(b.state.reactions).toEqual(expected);

    // Too soon after the last one: refused, and nobody hears it.
    expect(await b.socket.emitWithAck('room:react', { emoji: '👏' })).toEqual({
      ok: false,
      error: 'Slow down a little',
    });
    // Only the fixed list is allowed.
    for (const emoji of ['🍕', 'hi', '<b>x</b>', null, ['👍']]) {
      // @ts-expect-error: a hostile client can send anything
      const result = await a.socket.emitWithAck('room:react', { emoji });
      expect(result).toEqual({ ok: false, error: 'Unknown reaction' });
    }
    // Outside a room there's no one to react to.
    expect((await idle.socket.emitWithAck('room:react', { emoji: '👍' })).ok).toBe(false);

    // Give any stray event time to arrive before checking nothing leaked.
    await new Promise((r) => setTimeout(r, 50));
    expect(a.state.reactions).toEqual(expected);
    expect(outsider.state.reactions).toEqual([]);
    expect(idle.state.reactions).toEqual([]);
  });

  it('refuses joins from an address that keeps guessing codes, for a minute', async () => {
    const host = await client('1.1.1.1');
    const { code } = ok(
      await host.socket.emitWithAck('room:create', { name: 'A', token: token(1) }),
    );
    const guesser = await client('2.2.2.2');
    for (let i = 0; i < MAX_WRONG_CODES; i++) {
      const miss = await guesser.socket.emitWithAck('room:join', {
        code: 'ZZZZZ',
        name: 'B',
        token: token(2),
      });
      expect(miss).toMatchObject({ error: 'No room with that code. Check it and try again' });
    }
    const join = { code, name: 'B', token: token(2) };
    // Even the right code, and from a new connection, but only for that address.
    const again = await client('2.2.2.2');
    expect(await again.socket.emitWithAck('room:join', join)).toMatchObject({
      error: 'Too many wrong codes. Wait a minute and try again',
    });
    const friend = await client('3.3.3.3');
    ok(await friend.socket.emitWithAck('room:join', { ...join, token: token(3) }));

    skippedMs = WRONG_CODE_WINDOW_MS;
    ok(await again.socket.emitWithAck('room:join', join));
  });

  it("doesn't reveal through resume whether a room exists", async () => {
    const a = await client();
    const { code } = ok(await a.socket.emitWithAck('room:create', { name: 'A', token: token(1) }));
    const b = await client();
    const real = await b.socket.emitWithAck('room:resume', { code, token: token(2) });
    const fake = await b.socket.emitWithAck('room:resume', { code: 'ZZZZZ', token: token(2) });
    expect(real.ok).toBe(false);
    expect(fake).toEqual(real);
  });

  it('caps the open rooms of one address, counting an IPv6 network as one', async () => {
    const create = { name: 'A', token: token(1) };
    const rooms = [];
    for (let i = 0; i < MAX_ROOMS_PER_IP; i++) {
      const c = await client(`2001:db8:1:2:${i}::1`);
      ok(await c.socket.emitWithAck('room:create', create));
      rooms.push(c);
    }
    const extra = await client('2001:db8:1:2:ffff::1');
    expect((await extra.socket.emitWithAck('room:create', create)).ok).toBe(false);
    const elsewhere = await client('2001:db8:1:3::1');
    ok(await elsewhere.socket.emitWithAck('room:create', create));

    ok(await rooms[0]!.socket.emitWithAck('room:leave'));
    ok(await extra.socket.emitWithAck('room:create', create));
  });
});
