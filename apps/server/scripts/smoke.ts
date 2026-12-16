/**
 * Plays one real match over the network: `npm run smoke -w @least-count/server [url]`.
 *
 * Three players connect to `url` (default: the Vite dev server, which proxies to the game server),
 * create and join a room, add a bot, change a rule, and play to the end with each player moving
 * like a Medium bot. Halfway through, one player drops its connection and resumes its seat.
 * Exits with code 1 on any failure. Works against a deployed server too.
 */
import { chooseBotAction, seedRng, type PlayerView } from '@least-count/engine';
import type {
  Ack,
  ClientAction,
  ClientToServerEvents,
  RoomView,
  ServerToClientEvents,
} from '@least-count/protocol';
import { io, type Socket } from 'socket.io-client';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const url = process.argv[2] ?? 'http://localhost:5173';
const started = Date.now();

function log(message: string) {
  console.log(`[${((Date.now() - started) / 1000).toFixed(1)}s] ${message}`);
}

function ok<T extends object>(what: string, result: Ack<T>): T {
  if (!result.ok) throw new Error(`${what}: ${result.error}`);
  return result;
}

async function player(name: string, n: number) {
  const token = `smoke-${n}-${started}`.padEnd(20, '0');
  const state: { room: RoomView | null } = { room: null };
  const connectSocket = async () => {
    const socket: Client = io(url, { transports: ['websocket'], forceNew: true });
    socket.on('room:state', (room) => (state.room = room));
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', reject);
    });
    return socket;
  };
  return { name, token, state, socket: await connectSocket(), connectSocket };
}

function toMove(view: PlayerView, turn: number): ClientAction | null {
  const decision = chooseBotAction(view, 'medium', seedRng(turn));
  if (!decision) return null;
  const a = decision.action;
  switch (a.type) {
    case 'DROP':
      return { type: 'DROP', cardIds: a.cardIds };
    case 'DRAW':
      return a.source === 'open'
        ? { type: 'DRAW', source: 'open', cardId: a.cardId }
        : { type: 'DRAW', source: 'closed' };
    case 'SHOW':
    case 'REENTER':
      return { type: a.type };
    default:
      return null;
  }
}

async function main() {
  log(`connecting to ${url}`);
  const players = await Promise.all([player('Asha', 1), player('Ravi', 2), player('Padma', 3)]);
  const [host, ...guests] = players as [
    Awaited<ReturnType<typeof player>>,
    ...Awaited<ReturnType<typeof player>>[],
  ];

  const { code } = ok(
    'create',
    await host.socket.emitWithAck('room:create', { name: host.name, token: host.token }),
  );
  log(`room ${code} created`);
  for (const g of guests) {
    ok('join', await g.socket.emitWithAck('room:join', { code, name: g.name, token: g.token }));
  }
  ok('add bot', await host.socket.emitWithAck('room:addBot', { level: 'hard' }));
  ok(
    'rules',
    await host.socket.emitWithAck('room:update', {
      config: { turnTimerSeconds: 0, eliminationScore: 100 },
    }),
  );
  ok('start', await host.socket.emitWithAck('game:start'));
  log('game started with 3 players and a Hard bot');

  let moves = 0;
  let resumed = false;
  const deadline = Date.now() + 10 * 60_000;
  while (Date.now() < deadline) {
    const game = host.state.room?.game;
    if (!game) throw new Error('lost the game state');
    if (game.phase === 'MATCH_END') break;

    if (!resumed && game.roundNumber >= 2) {
      // Drop Ravi's connection and resume the seat, like a page refresh.
      const ravi = guests[0]!;
      const before = ravi.state.room!.you;
      ravi.socket.disconnect();
      ravi.state.room = null;
      ravi.socket = await ravi.connectSocket();
      ok('resume', await ravi.socket.emitWithAck('room:resume', { code, token: ravi.token }));
      await new Promise((r) => setTimeout(r, 100));
      const seatNow = (ravi.state as { room: RoomView | null }).room?.you;
      if (seatNow !== before) throw new Error('resume gave a different seat');
      log('Ravi dropped and resumed the same seat');
      resumed = true;
    }

    let acted = false;
    for (const p of players) {
      const view = p.state.room?.game;
      if (!view) continue;
      const myTurn = view.currentPlayerId === view.you;
      if (!(myTurn || (view.phase === 'ROUND_END' && view.canReenter))) continue;
      const move = toMove(view, view.turnNumber + moves);
      if (!move) continue;
      ok(`${p.name} ${move.type}`, await p.socket.emitWithAck('game:action', move));
      moves++;
      acted = true;
    }
    if (!acted && game.phase === 'ROUND_END') {
      for (const p of players) ok('ready', await p.socket.emitWithAck('game:nextRound'));
      const next = host.state.room?.game;
      if (next?.roundNumber !== game.roundNumber + 1) {
        throw new Error('everyone was ready, but the next round was not dealt');
      }
      log(`round ${game.roundNumber} scored, everyone ready, next round dealt`);
    }
    await new Promise((r) => setTimeout(r, acted ? 30 : 200));
  }

  const final = host.state.room?.game;
  if (final?.phase !== 'MATCH_END') throw new Error('the match did not finish in time');
  const winner = final.players.find((p) => p.id === final.winnerId);
  log(
    `match over after ${final.roundNumber} rounds and ${moves} human moves: ${winner?.name} wins`,
  );
  ok('back to lobby', await host.socket.emitWithAck('game:backToLobby'));
  await new Promise((r) => setTimeout(r, 100));
  if (guests[1]!.state.room?.status !== 'lobby')
    throw new Error('guests did not return to the lobby');
  log('everyone is back in the lobby');

  for (const p of players) p.socket.disconnect();
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(`✗ ${String(error)}`);
    process.exit(1);
  },
);
