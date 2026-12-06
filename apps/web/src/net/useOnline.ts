import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { BotLevel, PlayerId } from '@least-count/engine';
import type {
  Ack,
  ClientAction,
  ClientToServerEvents,
  RemovedReason,
  RoomUpdate,
  RoomView,
  ServerToClientEvents,
} from '@least-count/protocol';
import { saveRoomCode, savedRoomCode, tabToken } from './session';

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * The server's address. In development Vite proxies /socket.io to the local server, so the
 * default (this page's origin) works on phones on the same network too.
 */
const SERVER_URL: string | undefined = import.meta.env.VITE_SERVER_URL || undefined;

const ACK_TIMEOUT_MS = 8_000;

export type Connection = 'connecting' | 'online' | 'offline';

export interface OnlineState {
  connection: Connection;
  room: RoomView | null;
  /** When the latest room state arrived, on this device's clock. */
  receivedAt: number;
  /** Set when you lost your seat, until you join another room. */
  removed: RemovedReason | null;
  /** True while resuming a saved seat after a refresh. */
  resuming: boolean;
}

/**
 * One Socket.io connection for the online screens. It resumes your seat after a refresh or a
 * dropped connection, and turns every request into a promise of `{ ok, error }`.
 */
export function useOnline() {
  const socketRef = useRef<GameSocket | null>(null);
  const [state, setState] = useState<OnlineState>(() => ({
    connection: 'connecting',
    room: null,
    receivedAt: 0,
    removed: null,
    resuming: savedRoomCode() !== null,
  }));

  useEffect(() => {
    const socket: GameSocket = io(SERVER_URL, { transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      setState((s) => ({ ...s, connection: 'online' }));
      const code = savedRoomCode();
      if (!code) return;
      setState((s) => ({ ...s, resuming: true }));
      socket
        .timeout(ACK_TIMEOUT_MS)
        .emitWithAck('room:resume', { code, token: tabToken() })
        .then((result) => {
          if (!result.ok) {
            saveRoomCode(null);
            setState((s) => ({ ...s, room: null }));
          }
        })
        .catch(() => {})
        .finally(() => setState((s) => ({ ...s, resuming: false })));
    });
    socket.on('disconnect', () => setState((s) => ({ ...s, connection: 'offline' })));
    socket.io.on('reconnect_attempt', () => setState((s) => ({ ...s, connection: 'connecting' })));
    socket.on('connect_error', () => setState((s) => ({ ...s, connection: 'offline' })));

    socket.on('room:state', (room) => {
      saveRoomCode(room.code);
      setState((s) => ({ ...s, room, receivedAt: Date.now(), removed: null }));
    });
    socket.on('room:removed', ({ reason }) => {
      saveRoomCode(null);
      setState((s) => ({ ...s, room: null, removed: reason }));
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  /** Sends a request and waits for the server's answer (or a timeout). */
  const request = useCallback(
    async <E extends keyof ClientToServerEvents>(
      event: E,
      ...args: Parameters<ClientToServerEvents[E]> extends [...infer P, unknown] ? P : never
    ): Promise<Ack> => {
      const socket = socketRef.current;
      if (!socket?.connected) return { ok: false, error: 'Not connected to the server' };
      try {
        // emitWithAck's typing can't follow a generic event name, hence the cast.
        const timed = socket.timeout(ACK_TIMEOUT_MS) as unknown as {
          emitWithAck(e: string, ...a: unknown[]): Promise<Ack>;
        };
        return await timed.emitWithAck(event, ...args);
      } catch {
        return { ok: false, error: 'The server did not answer. Check your connection' };
      }
    },
    [],
  );

  const actions = {
    create: useCallback(
      async (name: string) => {
        setState((s) => ({ ...s, removed: null }));
        return request('room:create', { name, token: tabToken() });
      },
      [request],
    ),
    join: useCallback(
      async (code: string, name: string) => {
        setState((s) => ({ ...s, removed: null }));
        return request('room:join', { code, name, token: tabToken() });
      },
      [request],
    ),
    leave: useCallback(async () => {
      const result = await request('room:leave');
      saveRoomCode(null);
      setState((s) => ({ ...s, room: null }));
      return result;
    }, [request]),
    update: useCallback((update: RoomUpdate) => request('room:update', update), [request]),
    addBot: useCallback((level: BotLevel) => request('room:addBot', { level }), [request]),
    setBotLevel: useCallback(
      (playerId: PlayerId, level: BotLevel) => request('room:setBotLevel', { playerId, level }),
      [request],
    ),
    kick: useCallback((playerId: PlayerId) => request('room:kick', { playerId }), [request]),
    transferHost: useCallback(
      (playerId: PlayerId) => request('room:transferHost', { playerId }),
      [request],
    ),
    start: useCallback(() => request('game:start'), [request]),
    nextRound: useCallback(() => request('game:nextRound'), [request]),
    backToLobby: useCallback(() => request('game:backToLobby'), [request]),
    act: useCallback((move: ClientAction) => request('game:action', move), [request]),
    dismissRemoved: useCallback(() => setState((s) => ({ ...s, removed: null })), []),
  };

  return { ...state, ...actions };
}

export type Online = ReturnType<typeof useOnline>;
