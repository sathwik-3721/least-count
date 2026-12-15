import { getRandomValues } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import type { PlayerId } from '@least-count/engine';
import type { Ack, ClientToServerEvents, ServerToClientEvents } from '@least-count/protocol';
import { systemClock, type Clock } from './clock';
import { RoomError, SEAT_GONE, type Room } from './Room';
import { RoomManager } from './RoomManager';
import {
  parseAction,
  parseCode,
  parseLevel,
  parseName,
  parseAvatar,
  parsePlayerId,
  parseReaction,
  parseToken,
  parseUpdate,
} from './validate';

interface SocketData {
  code?: string;
  playerId?: PlayerId;
}

export type GameServer = Server<ClientToServerEvents, ServerToClientEvents, object, SocketData>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, object, SocketData>;

export interface RoomServerOptions {
  clock?: Clock;
  random?: () => number;
}

/** Wrong room codes one address may try per window, so open rooms can't be found by guessing. */
export const MAX_WRONG_CODES = 20;
export const WRONG_CODE_WINDOW_MS = 60_000;

/** Like Math.random, but unpredictable: room codes are what keeps strangers out of a room. */
const secureRandom = () => getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;

/**
 * Who to count limits against. Render sits behind Cloudflare, which sets `cf-connecting-ip` itself;
 * clients can fake `x-forwarded-for`.
 */
function clientIp(socket: GameSocket): string {
  const header = socket.handshake.headers['cf-connecting-ip'];
  const ip = typeof header === 'string' ? header : socket.handshake.address;
  // shortcut: an IPv6 home owns a whole /64, so count its first four groups. A `::` inside them
  // splits that home into several; parse the address fully if that gets abused.
  return ip.includes('.') ? ip : ip.split(':').slice(0, 4).join(':');
}

/**
 * Connects Socket.io to the rooms. Each socket sits in at most one seat; every room change sends
 * each connected player their own `RoomView`.
 */
export function attachRooms(io: GameServer, options: RoomServerOptions = {}): RoomManager {
  /** The socket currently holding each seat, keyed `${code}:${playerId}`. */
  const sockets = new Map<string, GameSocket>();
  const key = (code: string, playerId: PlayerId) => `${code}:${playerId}`;

  const clock = options.clock ?? systemClock;
  /** Wrong codes per address in the current window. */
  const wrongCodes = new Map<string, number>();
  let windowStartedAt = clock.now();

  /** The room with this code, for someone who isn't in it yet. */
  function findRoom(code: string, ip: string): Room {
    if (clock.now() - windowStartedAt >= WRONG_CODE_WINDOW_MS) {
      wrongCodes.clear();
      windowStartedAt = clock.now();
    }
    const wrong = wrongCodes.get(ip) ?? 0;
    // Checked before the lookup, so a right guess is refused too.
    if (wrong >= MAX_WRONG_CODES) {
      throw new RoomError('Too many wrong codes. Wait a minute and try again');
    }
    if (!manager.get(code)) wrongCodes.set(ip, wrong + 1);
    return manager.require(code);
  }

  const manager = new RoomManager({
    clock,
    random: options.random ?? secureRandom,
    events: {
      onChange: (room) => {
        for (const playerId of room.connectedHumans()) {
          sockets.get(key(room.code, playerId))?.emit('room:state', room.view(playerId));
        }
      },
      onSeatRemoved: (room, playerId, reason) => {
        const socket = sockets.get(key(room.code, playerId));
        sockets.delete(key(room.code, playerId));
        if (socket) {
          socket.data = {};
          socket.emit('room:removed', { reason });
        }
      },
      onReaction: (room, playerId, emoji) => {
        // Only the sockets seated in this room: a reaction never leaves its table.
        for (const id of room.connectedHumans()) {
          sockets.get(key(room.code, id))?.emit('room:reaction', { playerId, emoji });
        }
      },
      onClose: (room) => {
        for (const [k, socket] of sockets) {
          if (!k.startsWith(`${room.code}:`)) continue;
          sockets.delete(k);
          socket.data = {};
          socket.emit('room:removed', { reason: 'closed' });
        }
      },
    },
  });

  io.on('connection', (socket: GameSocket) => {
    const ip = clientIp(socket);

    /** Wraps a handler: runs it, and replies `{ ok: false, error }` if it throws. */
    function handle<A extends unknown[], R extends object>(
      run: (...args: A) => R | void,
    ): (...args: [...A, unknown]) => void {
      return (...args) => {
        // Clients should always send an ack callback, but don't trust that they do.
        const reply = args.at(-1);
        const hasReply = typeof reply === 'function';
        const respond = hasReply ? (reply as (r: Ack<R>) => void) : () => {};
        try {
          const result = run(...((hasReply ? args.slice(0, -1) : args) as A));
          respond({ ok: true, ...(result ?? {}) } as Ack<R>);
        } catch (error) {
          if (!(error instanceof RoomError)) console.error('[rooms]', error);
          respond({
            ok: false,
            error: error instanceof RoomError ? error.message : 'Something went wrong',
          });
        }
      };
    }

    /** The room and seat this socket is in, or a RoomError. */
    function seated(): { room: Room; playerId: PlayerId } {
      const { code, playerId } = socket.data;
      const room = code ? manager.get(code) : undefined;
      if (!room || !playerId || !room.hasSeat(playerId)) {
        throw new RoomError('You are not in a room');
      }
      return { room, playerId };
    }

    function sit(room: Room, playerId: PlayerId) {
      const k = key(room.code, playerId);
      const old = socket.data;
      if (old.code && old.playerId && key(old.code, old.playerId) !== k) {
        // One socket, one seat: the seat it held goes offline, so its hold can free it.
        sockets.delete(key(old.code, old.playerId));
        socket.data = {};
        const oldRoom = manager.get(old.code);
        if (oldRoom?.hasSeat(old.playerId)) oldRoom.disconnect(old.playerId);
      }
      const previous = sockets.get(k);
      if (previous && previous !== socket) {
        // The same seat opened in another tab: the newest tab wins.
        previous.data = {};
        previous.emit('room:removed', { reason: 'replaced' });
      }
      sockets.set(k, socket);
      socket.data = { code: room.code, playerId };
      socket.emit('room:state', room.view(playerId));
    }

    /** Leaves the current room, if any, before joining another. */
    function standUp() {
      const { code, playerId } = socket.data;
      if (!code || !playerId) return;
      const room = manager.get(code);
      sockets.delete(key(code, playerId));
      socket.data = {};
      if (room?.hasSeat(playerId)) room.leave(playerId);
    }

    socket.on(
      'room:create',
      handle((payload: unknown) => {
        const p = payload as Record<string, unknown> | null;
        const token = parseToken(p?.token);
        const name = parseName(p?.name);
        standUp();
        const room = manager.create({ token, name, avatar: parseAvatar(p?.avatar) }, ip);
        sit(room, room.hostId);
        return { code: room.code };
      }),
    );

    socket.on(
      'room:join',
      handle((payload: unknown) => {
        const p = payload as Record<string, unknown> | null;
        const token = parseToken(p?.token);
        const room = findRoom(parseCode(p?.code), ip);
        if (socket.data.code !== room.code) standUp();
        sit(room, room.join(token, parseName(p?.name), parseAvatar(p?.avatar)));
      }),
    );

    socket.on(
      'room:resume',
      handle((payload: unknown) => {
        const p = payload as Record<string, unknown> | null;
        const token = parseToken(p?.token);
        const room = manager.get(parseCode(p?.code));
        // The same answer as an unknown token, so this can't be used to test room codes.
        if (!room) throw new RoomError(SEAT_GONE);
        sit(room, room.resume(token));
      }),
    );

    socket.on(
      'room:leave',
      handle(() => {
        seated();
        standUp();
      }),
    );

    socket.on(
      'room:update',
      handle((payload: unknown) => {
        const { room, playerId } = seated();
        room.update(playerId, parseUpdate(payload));
      }),
    );

    socket.on(
      'room:addBot',
      handle((payload: unknown) => {
        const { room, playerId } = seated();
        room.addBot(playerId, parseLevel((payload as Record<string, unknown> | null)?.level));
      }),
    );

    socket.on(
      'room:setBotLevel',
      handle((payload: unknown) => {
        const { room, playerId } = seated();
        const p = payload as Record<string, unknown> | null;
        room.setBotLevel(playerId, parsePlayerId(p?.playerId), parseLevel(p?.level));
      }),
    );

    socket.on(
      'room:kick',
      handle((payload: unknown) => {
        const { room, playerId } = seated();
        room.kick(playerId, parsePlayerId((payload as Record<string, unknown> | null)?.playerId));
      }),
    );

    socket.on(
      'room:transferHost',
      handle((payload: unknown) => {
        const { room, playerId } = seated();
        room.transferHost(
          playerId,
          parsePlayerId((payload as Record<string, unknown> | null)?.playerId),
        );
      }),
    );

    socket.on(
      'game:start',
      handle(() => {
        const { room, playerId } = seated();
        room.start(playerId);
      }),
    );

    socket.on(
      'game:nextRound',
      handle(() => {
        const { room, playerId } = seated();
        room.nextRound(playerId);
      }),
    );

    socket.on(
      'game:backToLobby',
      handle(() => {
        const { room, playerId } = seated();
        room.backToLobby(playerId);
      }),
    );

    socket.on(
      'game:rematch',
      handle(() => {
        const { room, playerId } = seated();
        room.rematch(playerId);
      }),
    );

    socket.on(
      'game:action',
      handle((payload: unknown) => {
        const { room, playerId } = seated();
        room.act(playerId, parseAction(payload));
      }),
    );

    socket.on(
      'room:react',
      handle((payload: unknown) => {
        const { room, playerId } = seated();
        room.react(playerId, parseReaction((payload as Record<string, unknown> | null)?.emoji));
      }),
    );

    socket.on('disconnect', () => {
      const { code, playerId } = socket.data;
      if (!code || !playerId) return;
      const k = key(code, playerId);
      if (sockets.get(k) !== socket) return;
      sockets.delete(k);
      const room = manager.get(code);
      if (room?.hasSeat(playerId)) room.disconnect(playerId);
    });
  });

  return manager;
}
