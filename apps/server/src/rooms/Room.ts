import { getRandomValues } from 'node:crypto';
import {
  applyAction,
  BOT_LEVELS,
  chooseBotAction,
  createMatch,
  DEFAULT_RULES,
  getPlayerView,
  MAX_PLAYERS,
  MIN_PLAYERS,
  resolveRuleConfig,
  seedRng,
  type Action,
  type BotLevel,
  type GameState,
  type PlayerId,
  type RngState,
  type RuleConfig,
} from '@least-count/engine';
import {
  appendLog,
  BOT_NAMES,
  cardsDealt,
  cleanName,
  freeAvatar,
  dealAnimationMs,
  describeAction,
  logFor,
  NEXT_ROUND_SECONDS,
  REACTION_BURST,
  REACTION_MIN_GAP_MS,
  roundDealtEntry,
  SEAT_HOLD_SECONDS,
  toEngineAction,
  turnKey,
  type ClientAction,
  type LogEntry,
  type Reaction,
  type RemovedReason,
  type RoomUpdate,
  type RoomView,
  type SeatView,
} from '@least-count/protocol';
import type { Clock } from './clock';

/** A rule the caller broke (not the host, wrong time, room full…). The message is shown to the player. */
export class RoomError extends Error {}

export const SEAT_GONE = 'Your seat in this room is gone';

export interface RoomEvents {
  /** Something visible changed: send every seated player their new view. */
  onChange(room: Room): void;
  /** A human lost their seat. */
  onSeatRemoved(room: Room, playerId: PlayerId, reason: RemovedReason): void;
  /** No humans are left. The room has already stopped its timers. */
  onClose(room: Room): void;
  /** A player reacted: pass it to everyone at the table. Not part of the room's state. */
  onReaction(room: Room, playerId: PlayerId, emoji: Reaction): void;
}

export interface RoomDeps {
  readonly clock: Clock;
  /** Uniform in [0, 1), like Math.random. Injected so tests are repeatable. */
  readonly random: () => number;
  readonly events: RoomEvents;
}

interface Seat {
  readonly id: PlayerId;
  name: string;
  avatar: number;
  kind: 'human' | 'bot';
  botLevel: BotLevel | null;
  /** The secret a human's browser presents to reclaim the seat. Null for bots. */
  token: string | null;
  connected: boolean;
  /** A human seat played by a bot because its player was away longer than the hold. */
  botControlled: boolean;
  holdTimer: unknown;
}

/** The level a bot plays at when it stands in for a disconnected player. */
const STAND_IN_LEVEL: BotLevel = 'medium';

/** Bot "thinking" time before each kind of move, in ms. */
const BOT_DELAY = { DRAW: 650, REENTER: 600, default: 1000 } as const;

/**
 * One room: its seats, host settings and, once started, the match.
 *
 * The room runs the match on its own: bots move after a short delay, the turn timer sends
 * TIMEOUT, and the next round deals after a countdown. Everything time-based goes through the
 * injected clock, and only `view()` output ever leaves the room.
 */
export class Room {
  readonly code: string;
  hostId: PlayerId;
  locked = false;
  config: RuleConfig = DEFAULT_RULES;
  status: 'lobby' | 'playing' = 'lobby';
  closed = false;

  private readonly seats: Seat[] = [];
  private game: GameState | null = null;
  private botRng: RngState = seedRng(0);
  private log: LogEntry[] = [];
  private turnStartedAt = 0;
  /** When the game last moved on. Bots think from here, so re-arming the timer never adds time. */
  private stepStartedAt = 0;
  /** Counts matches dealt in this room, so a client can tell a rematch from the match before it. */
  private matchNumber = 0;
  private gameTimer: unknown = null;
  /** Who has tapped Ready since the round ended. */
  private readonly ready = new Set<PlayerId>();
  /** When each player last reacted (only the times inside the burst window are kept). */
  private readonly reactedAt = new Map<PlayerId, number[]>();

  constructor(
    code: string,
    host: { token: string; name: string; avatar?: number },
    private readonly deps: RoomDeps,
  ) {
    this.code = code;
    this.hostId = this.addHumanSeat(host.token, host.name, host.avatar ?? 0).id;
  }

  // -------------------------------------------------------------------------
  // Seats and connections

  /** Joins (or rejoins, with the same token) and returns your player id. */
  join(token: string, name: string, avatar = 0): PlayerId {
    const existing = this.seatByToken(token);
    if (existing) {
      this.reconnect(existing);
      return existing.id;
    }
    if (this.status === 'playing') throw new RoomError('This game has already started');
    if (this.locked) throw new RoomError('This room is locked');
    if (this.seats.length >= MAX_PLAYERS) throw new RoomError('This room is full');
    const seat = this.addHumanSeat(token, name, avatar);
    this.changed();
    return seat.id;
  }

  /** Reclaims a seat after a refresh or a dropped connection. */
  resume(token: string): PlayerId {
    const seat = this.seatByToken(token);
    if (!seat) throw new RoomError(SEAT_GONE);
    this.reconnect(seat);
    return seat.id;
  }

  /** The player's connection dropped. Their seat is held for SEAT_HOLD_SECONDS. */
  disconnect(playerId: PlayerId) {
    const seat = this.seat(playerId);
    if (seat.kind !== 'human' || !seat.connected) return;
    seat.connected = false;
    this.clearHold(seat);
    seat.holdTimer = this.deps.clock.setTimeout(
      () => this.holdExpired(seat),
      SEAT_HOLD_SECONDS * 1000,
    );
    // They may have been the last one the table was waiting for.
    if (!this.dealIfReady()) this.changed();
  }

  leave(playerId: PlayerId) {
    const seat = this.seat(playerId);
    this.releaseSeat(seat);
    this.afterHumanLeft(seat);
  }

  // -------------------------------------------------------------------------
  // Host actions

  update(by: PlayerId, update: RoomUpdate) {
    this.requireHost(by);
    if (update.config) {
      if (this.status === 'playing') throw new RoomError('Rules can only change between games');
      try {
        this.config = resolveRuleConfig({ ...this.config, ...update.config });
      } catch {
        throw new RoomError('That setting is not allowed');
      }
    }
    if (update.locked !== undefined) this.locked = update.locked;
    this.changed();
  }

  addBot(by: PlayerId, level: BotLevel) {
    this.requireHost(by);
    this.requireLobby();
    if (!BOT_LEVELS.includes(level)) throw new RoomError('Unknown bot level');
    if (this.seats.length >= MAX_PLAYERS) throw new RoomError('The table is full');
    const used = new Set(this.seats.map((s) => s.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? `Bot ${this.seats.length + 1}`;
    this.seats.push({
      id: this.newId(),
      name,
      avatar: freeAvatar(this.seats.map((s) => s.avatar)),
      kind: 'bot',
      botLevel: level,
      token: null,
      connected: true,
      botControlled: false,
      holdTimer: null,
    });
    this.changed();
  }

  setBotLevel(by: PlayerId, playerId: PlayerId, level: BotLevel) {
    this.requireHost(by);
    this.requireLobby();
    const seat = this.seat(playerId);
    if (seat.kind !== 'bot') throw new RoomError('Only bots have a level');
    if (!BOT_LEVELS.includes(level)) throw new RoomError('Unknown bot level');
    seat.botLevel = level;
    this.changed();
  }

  /**
   * In the lobby: removes a bot or a player. During a game: hands a disconnected player's seat
   * to a bot for good (seats can't be removed mid-match).
   */
  kick(by: PlayerId, playerId: PlayerId) {
    this.requireHost(by);
    if (playerId === by) throw new RoomError("You can't remove yourself");
    const seat = this.seat(playerId);
    if (this.status === 'playing') {
      if (seat.kind === 'bot') throw new RoomError("Bots can't leave a game in progress");
      if (seat.connected) throw new RoomError('Only disconnected players can be removed mid-game');
    }
    const wasHuman = seat.kind === 'human';
    this.releaseSeat(seat);
    if (wasHuman) this.deps.events.onSeatRemoved(this, seat.id, 'kicked');
    this.afterHumanLeft(seat);
  }

  transferHost(by: PlayerId, playerId: PlayerId) {
    this.requireHost(by);
    const seat = this.seat(playerId);
    if (seat.kind !== 'human') throw new RoomError('Only a player can be host');
    this.hostId = seat.id;
    this.changed();
  }

  start(by: PlayerId) {
    this.requireHost(by);
    this.requireLobby();
    if (this.seats.length < MIN_PLAYERS) {
      throw new RoomError(`You need at least ${MIN_PLAYERS} players: add a bot or invite a friend`);
    }
    this.dealMatch();
  }

  /**
   * After a match: a fresh match with the same seats and rules, without the lobby. Seats a bot
   * took over stay bots, and a disconnected player's hold carries on.
   */
  rematch(by: PlayerId) {
    this.requireHost(by);
    if (this.game?.phase !== 'MATCH_END') throw new RoomError('The match is still going');
    this.dealMatch();
  }

  private dealMatch() {
    // 128 random bits each: a player must not be able to find the seed from the cards they see.
    const seed = [...getRandomValues(new Uint32Array(4))];
    this.game = createMatch({
      players: this.seats.map((s) => ({ id: s.id, name: s.name })),
      config: this.config,
      seed,
    });
    this.botRng = seedRng([...getRandomValues(new Uint32Array(4))]);
    this.log = appendLog([], [roundDealtEntry(this.game)]);
    this.status = 'playing';
    this.ready.clear();
    this.matchNumber++;
    // The first turn starts once the deal animation has played.
    this.turnStartedAt = this.deps.clock.now() + dealAnimationMs(cardsDealt(this.game));
    this.stepStartedAt = this.turnStartedAt;
    this.changed();
  }

  /** This player is ready for the next round. It deals once everyone is, or after the countdown. */
  nextRound(by: PlayerId) {
    if (this.seat(by).kind !== 'human') throw new RoomError('That seat is played by a bot');
    if (this.game?.phase !== 'ROUND_END') throw new RoomError('The round is still going');
    if (this.ready.has(by)) return;
    this.ready.add(by);
    if (!this.dealIfReady()) this.changed();
  }

  /** After a match: everyone returns to the lobby, where the host can change rules and start again. */
  backToLobby(by: PlayerId) {
    this.requireHost(by);
    if (this.game?.phase !== 'MATCH_END') throw new RoomError('The match is still going');
    this.status = 'lobby';
    this.game = null;
    this.log = [];
    // Seats a bot took over for good, from players who left, stay as bots. Players whose hold ran
    // out mid-match (a stand-in is playing for them) have no timer left to free their seat, so free it now.
    const gone = this.seats.filter((s) => s.kind === 'human' && s.botControlled);
    for (const seat of gone) this.releaseSeat(seat);
    if (gone[0]) this.afterHumanLeft(gone[0]);
    else this.changed();
  }

  // -------------------------------------------------------------------------
  // Playing

  act(playerId: PlayerId, move: ClientAction) {
    const seat = this.seat(playerId);
    if (!this.game || this.status !== 'playing') throw new RoomError('No game is running');
    if (seat.kind !== 'human') throw new RoomError('That seat is played by a bot');
    const error = this.apply(toEngineAction(move, playerId));
    if (error) throw new RoomError(error);
  }

  /**
   * A quick reaction, passed straight to everyone at the table. Rate limited per player: one a
   * second, and REACTION_BURST.count within its window.
   */
  react(playerId: PlayerId, emoji: Reaction) {
    const seat = this.seat(playerId);
    if (seat.kind !== 'human') throw new RoomError('That seat is played by a bot');
    if (this.status !== 'playing') throw new RoomError('Reactions are for the table');
    const now = this.deps.clock.now();
    const recent = (this.reactedAt.get(playerId) ?? []).filter(
      (t) => now - t < REACTION_BURST.windowMs,
    );
    const last = recent.at(-1);
    if (
      (last !== undefined && now - last < REACTION_MIN_GAP_MS) ||
      recent.length >= REACTION_BURST.count
    ) {
      this.reactedAt.set(playerId, recent);
      throw new RoomError('Slow down a little');
    }
    recent.push(now);
    this.reactedAt.set(playerId, recent);
    this.deps.events.onReaction(this, playerId, emoji);
  }

  // -------------------------------------------------------------------------
  // Views

  view(playerId: PlayerId): RoomView {
    return {
      code: this.code,
      you: playerId,
      hostId: this.hostId,
      locked: this.locked,
      status: this.status,
      config: this.config,
      seats: this.seats.map(seatView),
      game: this.game ? getPlayerView(this.game, playerId) : null,
      matchNumber: this.matchNumber,
      log: logFor(this.log, playerId),
      ready: [...this.ready],
      // Negative while a deal is still animating: the client's clock starts when it ends.
      turnElapsedMs: this.deps.clock.now() - this.turnStartedAt,
    };
  }

  /** Ids of the humans who should receive views (seated and connected). */
  connectedHumans(): PlayerId[] {
    return this.seats.filter((s) => s.kind === 'human' && s.connected).map((s) => s.id);
  }

  hasSeat(playerId: PlayerId): boolean {
    return this.seats.some((s) => s.id === playerId);
  }

  /** For tests and debugging only. Never send this anywhere. */
  get state(): GameState | null {
    return this.game;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.clearGameTimer();
    for (const seat of this.seats) this.clearHold(seat);
    this.deps.events.onClose(this);
  }

  // -------------------------------------------------------------------------
  // Internals

  private addHumanSeat(token: string, name: string, avatar: number): Seat {
    const seat: Seat = {
      id: this.newId(),
      name: this.uniqueName(cleanName(name) || `Player ${this.seats.length + 1}`),
      avatar,
      kind: 'human',
      botLevel: null,
      token,
      connected: true,
      botControlled: false,
      holdTimer: null,
    };
    this.seats.push(seat);
    return seat;
  }

  private uniqueName(name: string): string {
    const used = new Set(this.seats.map((s) => s.name));
    if (!used.has(name)) return name;
    for (let n = 2; ; n++) if (!used.has(`${name} ${n}`)) return `${name} ${n}`;
  }

  private newId(): PlayerId {
    let id: string;
    do {
      id = `p${Math.floor(this.deps.random() * 36 ** 6)
        .toString(36)
        .padStart(6, '0')}`;
    } while (this.seats.some((s) => s.id === id));
    return id;
  }

  private seat(playerId: PlayerId): Seat {
    const seat = this.seats.find((s) => s.id === playerId);
    if (!seat) throw new RoomError('That player is not in this room');
    return seat;
  }

  private seatByToken(token: string): Seat | undefined {
    return this.seats.find((s) => s.kind === 'human' && s.token === token);
  }

  private requireHost(playerId: PlayerId) {
    if (playerId !== this.hostId) throw new RoomError('Only the host can do that');
  }

  private requireLobby() {
    if (this.status !== 'lobby') throw new RoomError('Wait until the game is over');
  }

  private reconnect(seat: Seat) {
    // Already here (a second tab, or a repeated resume): nothing changed for the table.
    if (seat.connected) return;
    this.clearHold(seat);
    seat.connected = true;
    seat.botControlled = false;
    this.changed();
  }

  private clearHold(seat: Seat) {
    if (seat.holdTimer !== null) this.deps.clock.clearTimeout(seat.holdTimer);
    seat.holdTimer = null;
  }

  private holdExpired(seat: Seat) {
    seat.holdTimer = null;
    if (seat.connected || seat.kind !== 'human') return;
    if (this.status === 'lobby') {
      this.releaseSeat(seat);
    } else {
      seat.botControlled = true;
    }
    this.afterHumanLeft(seat);
  }

  /**
   * Takes a human out of their seat: in the lobby the seat goes; mid-game a bot keeps playing it.
   */
  private releaseSeat(seat: Seat) {
    this.clearHold(seat);
    if (this.status === 'lobby') {
      this.seats.splice(this.seats.indexOf(seat), 1);
    } else {
      seat.kind = 'bot';
      seat.botLevel = STAND_IN_LEVEL;
      seat.token = null;
      seat.connected = true;
      seat.botControlled = false;
    }
  }

  /** Moves the host role on and closes the room if no humans are left. */
  private afterHumanLeft(seat: Seat) {
    const humans = this.seats.filter((s) => s.kind === 'human');
    const connected = humans.filter((s) => s.connected);
    if (connected.length === 0 && humans.every((s) => s.holdTimer === null)) {
      this.close();
      return;
    }
    const hostSeat = this.seats.find((s) => s.id === this.hostId);
    const hostGone =
      !hostSeat || hostSeat.kind !== 'human' || (hostSeat.id === seat.id && !hostSeat.connected);
    if (hostGone) {
      const next = connected[0] ?? humans[0];
      if (next) this.hostId = next.id;
    }
    if (!this.dealIfReady()) this.changed();
  }

  /** Applies an engine action and logs it. Returns an error message if the engine refused. */
  private apply(action: Action): string | null {
    if (!this.game) return 'No game is running';
    const before = this.game;
    const result = applyAction(before, action);
    if (!result.ok) return result.error.message;
    const after = result.state;
    this.game = after;
    this.log = appendLog(this.log, describeAction(before, action, after));
    // A fresh deal: the first turn starts once the deal animation has played.
    const grace = action.type === 'NEXT_ROUND' ? dealAnimationMs(cardsDealt(after)) : 0;
    this.stepStartedAt = this.deps.clock.now() + grace;
    if (turnKey(before) !== turnKey(after)) this.turnStartedAt = this.stepStartedAt;
    this.changed();
    return null;
  }

  /** Between rounds, deals once every connected person is ready. Returns whether it dealt. */
  private dealIfReady(): boolean {
    const waitingOn = this.connectedHumans();
    if (
      this.game?.phase !== 'ROUND_END' ||
      waitingOn.length === 0 ||
      !waitingOn.every((id) => this.ready.has(id))
    ) {
      return false;
    }
    this.dealNextRound();
    return true;
  }

  private dealNextRound() {
    this.ready.clear();
    // Bots decide about re-entry before the deal.
    for (let step = this.pendingBotStep(); step; step = this.pendingBotStep()) {
      this.botRng = step.rng;
      if (this.apply(step.action)) break;
    }
    this.apply({ type: 'NEXT_ROUND' });
  }

  /** Every change: reschedule the game timer, then tell the players. */
  private changed() {
    if (this.closed) return;
    this.scheduleGameTimer();
    this.deps.events.onChange(this);
  }

  private clearGameTimer() {
    if (this.gameTimer !== null) this.deps.clock.clearTimeout(this.gameTimer);
    this.gameTimer = null;
  }

  /** Arms the one timer that moves the game on: a bot's move, a turn timeout, or the next deal. */
  private scheduleGameTimer() {
    this.clearGameTimer();
    const game = this.game;
    if (this.status !== 'playing' || !game) return;
    const { clock } = this.deps;

    const step = this.pendingBotStep();
    if (step) {
      const delay =
        step.action.type === 'DRAW'
          ? BOT_DELAY.DRAW
          : step.action.type === 'REENTER'
            ? BOT_DELAY.REENTER
            : BOT_DELAY.default;
      // After a deal, stepStartedAt is still ahead: the bot waits for the animation too.
      this.gameTimer = clock.setTimeout(
        () => {
          this.gameTimer = null;
          this.botRng = step.rng;
          this.apply(step.action);
        },
        Math.max(0, this.stepStartedAt + delay - clock.now()),
      );
      return;
    }

    const elapsed = clock.now() - this.turnStartedAt;
    if (game.phase === 'ROUND_END') {
      this.gameTimer = clock.setTimeout(
        () => {
          this.gameTimer = null;
          this.dealNextRound();
        },
        Math.max(0, NEXT_ROUND_SECONDS * 1000 - elapsed),
      );
      return;
    }

    const seconds = game.config.turnTimerSeconds;
    const current = game.currentPlayerId;
    if (
      seconds > 0 &&
      current &&
      (game.phase === 'AWAITING_ACTION' || game.phase === 'AWAITING_DRAW')
    ) {
      this.gameTimer = clock.setTimeout(
        () => {
          this.gameTimer = null;
          this.apply({ type: 'TIMEOUT', playerId: current });
        },
        Math.max(0, seconds * 1000 - elapsed),
      );
    }
  }

  /** The next move a bot (or a bot standing in for an absent player) wants to make. */
  private pendingBotStep(): { action: Action; rng: RngState } | null {
    const game = this.game;
    if (!game) return null;
    const candidates =
      game.phase === 'ROUND_END'
        ? this.seats.filter(isBotDriven)
        : this.seats.filter((s) => s.id === game.currentPlayerId && isBotDriven(s));
    for (const seat of candidates) {
      const level = seat.botLevel ?? STAND_IN_LEVEL;
      const decision = chooseBotAction(
        getPlayerView(game, seat.id, { botMemory: true }),
        level,
        this.botRng,
      );
      if (decision) return { action: decision.action, rng: decision.rng };
    }
    return null;
  }
}

function isBotDriven(seat: Seat): boolean {
  return seat.kind === 'bot' || seat.botControlled;
}

function seatView(seat: Seat): SeatView {
  return {
    id: seat.id,
    name: seat.name,
    avatar: seat.avatar,
    kind: seat.kind,
    botLevel: seat.kind === 'bot' ? seat.botLevel : null,
    connected: seat.connected,
    botControlled: seat.botControlled,
  };
}
