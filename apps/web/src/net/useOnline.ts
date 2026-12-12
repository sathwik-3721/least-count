import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { BotLevel, PlayerId } from '@least-count/engine';
import {
  REACTION_SHOW_MS,
  type Ack,
  type ClientAction,
  type ClientToServerEvents,
  type Reaction,
  type RemovedReason,
  type RoomUpdate,
  type RoomView,
  type ServerToClientEvents,
} from '@least-count/protocol';
import { SERVER_URL } from './health';
import { saveRoomCode, savedRoomCode, tabToken } from './session';

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const ACK_TIMEOUT_MS = 8_000;
/** After an unanswered resume, try again this soon (while still connected). */
const RESUME_RETRY_MS = 1_500;

export type Connection = 'connecting' | 'online' | 'offline';

/** A reaction on show over someone's seat. `id` changes with each one, so a repeat replays. */
export interface ShownReaction {
  readonly id: number;
  readonly emoji: Reaction;
}

export interface OnlineState {
  connection: Connection;
  room: RoomView | null;
  /** When the latest room state arrived, on this device's clock. */
  receivedAt: number;
  /** Set when you lost your seat, until you join another room. */
  removed: RemovedReason | null;
  /** True while resuming a saved seat after a refresh. */
  resuming: boolean;
  /** The reaction showing over each seat, for REACTION_SHOW_MS after it arrives. */
  reactions: Readonly<Record<PlayerId, ShownReaction>>;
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
    reactions: {},
  }));

  useEffect(() => {
    const socket: GameSocket = io(SERVER_URL, { transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const reactionTimers = new Set<ReturnType<typeof setTimeout>>();
    let reactionId = 0;

    /**
     * Asks for this tab's saved seat back. `resuming` stays true until the server actually
     * answers, so a slow or dropped answer retries instead of showing the join form to someone
     * who still has a seat (a later `connect` also retries).
     */
    const resume = () => {
      clearTimeout(retryTimer);
      const code = savedRoomCode();
      if (!code) {
        setState((s) => ({ ...s, resuming: false }));
        return;
      }
      setState((s) => ({ ...s, resuming: true }));
      socket
        .timeout(ACK_TIMEOUT_MS)
        .emitWithAck('room:resume', { code, token: tabToken() })
        .then((result) => {
          if (!result.ok) {
            saveRoomCode(null);
            setState((s) => ({ ...s, room: null }));
          }
          setState((s) => ({ ...s, resuming: false }));
        })
        .catch(() => {
          if (socket.connected) retryTimer = setTimeout(resume, RESUME_RETRY_MS);
        });
    };

    socket.on('connect', () => {
      setState((s) => ({ ...s, connection: 'online' }));
      resume();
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
      setState((s) => ({ ...s, room: null, removed: reason, reactions: {} }));
    });
    socket.on('room:reaction', ({ playerId, emoji }) => {
      const id = ++reactionId;
      setState((s) => ({ ...s, reactions: { ...s.reactions, [playerId]: { id, emoji } } }));
      const timer = setTimeout(() => {
        reactionTimers.delete(timer);
        setState((s) => {
          // A newer reaction from the same player replaced this one: leave it be.
          if (s.reactions[playerId]?.id !== id) return s;
          const { [playerId]: _gone, ...rest } = s.reactions;
          return { ...s, reactions: rest };
        });
      }, REACTION_SHOW_MS);
      reactionTimers.add(timer);
    });

    return () => {
      clearTimeout(retryTimer);
      for (const timer of reactionTimers) clearTimeout(timer);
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
      async (name: string, avatar: number) => {
        setState((s) => ({ ...s, removed: null }));
        return request('room:create', { name, token: tabToken(), avatar });
      },
      [request],
    ),
    join: useCallback(
      async (code: string, name: string, avatar: number) => {
        setState((s) => ({ ...s, removed: null }));
        return request('room:join', { code, name, token: tabToken(), avatar });
      },
      [request],
    ),
    leave: useCallback(async () => {
      const result = await request('room:leave');
      saveRoomCode(null);
      setState((s) => ({ ...s, room: null, reactions: {} }));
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
    rematch: useCallback(() => request('game:rematch'), [request]),
    act: useCallback((move: ClientAction) => request('game:action', move), [request]),
    /** Refusals (too fast) aren't worth showing: the tray just doesn't pop anything. */
    react: useCallback((emoji: Reaction) => request('room:react', { emoji }), [request]),
    dismissRemoved: useCallback(() => setState((s) => ({ ...s, removed: null })), []),
  };

  return { ...state, ...actions };
}

export type Online = ReturnType<typeof useOnline>;
