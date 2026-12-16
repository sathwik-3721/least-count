import type {
  Action,
  BotLevel,
  GameState,
  PlayerId,
  PlayerView,
  RuleConfig,
} from '@least-count/engine';
import type { LogEntry } from './log';

// ---------------------------------------------------------------------------
// Constants shared by the server and the browser

/** Room codes avoid characters that are easy to misread: 0/O, 1/I/L. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 5;
export const MAX_NAME_LENGTH = 20;
/** A disconnected player's seat is held this long before a bot takes over (or, in the lobby, it's freed). */
export const SEAT_HOLD_SECONDS = 60;
/** Seconds between a Show and the next deal, unless everyone is ready sooner. */
export const NEXT_ROUND_SECONDS = 12;
/**
 * The shuffle-and-deal animation after each deal: a riffle, then one card at a time round the
 * table (player 1, player 2, … then round again), each card flying for `DEAL_FLIGHT_MS`.
 * The first turn of a round starts once it's over (in rooms and in solo play), so nobody moves
 * while cards are in flight. See `dealAnimationMs`.
 */
export const DEAL_SHUFFLE_MS = 600;
export const DEAL_FLIGHT_MS = 550;
/** The gap between one card leaving the deck and the next. */
export const DEAL_STAGGER_MS = 110;
/** With many players the gap shrinks, so a deal never spreads over more than this. */
const DEAL_MAX_SPREAD_MS = 3_500;

/** How many cards a deal hands out: `cardsPerPlayer` to everyone still in the match. */
export function cardsDealt(game: {
  readonly players: readonly { readonly status: string }[];
  readonly config: { readonly cardsPerPlayer: number };
}): number {
  return game.players.filter((p) => p.status !== 'eliminated').length * game.config.cardsPerPlayer;
}

/**
 * Changes when a new turn starts or the round ends: the turn timer restarts then. Solo and the
 * server both use it, so their timers agree.
 */
export function turnKey(state: GameState): string {
  const pause = state.phase === 'ROUND_END' || state.phase === 'MATCH_END';
  return `${state.round.number}:${state.round.turnNumber}:${pause ? state.phase : 'play'}`;
}

/** The gap between cards in a deal of `cards` cards. */
export function dealStaggerMs(cards: number): number {
  return cards <= 1 ? 0 : Math.min(DEAL_STAGGER_MS, DEAL_MAX_SPREAD_MS / (cards - 1));
}

/** How long the whole shuffle-and-deal takes for `cards` cards, with a short pause at the end. */
export function dealAnimationMs(cards: number): number {
  return Math.round(
    DEAL_SHUFFLE_MS + Math.max(0, cards - 1) * dealStaggerMs(cards) + DEAL_FLIGHT_MS + 150,
  );
}
/** Bot seat names, used in order. */
export const BOT_NAMES = ['Ravi', 'Lakshmi', 'Srinu', 'Padma', 'Venkat', 'Anjali', 'Kiran'];

/** Players pick one of this many avatars (drawn by the web app); bots get the first free one. */
export const AVATAR_COUNT = 12;

/** The lowest avatar nobody in `taken` has, so bots never look like each other or you. */
export function freeAvatar(taken: readonly number[]): number {
  for (let i = 0; i < AVATAR_COUNT; i++) if (!taken.includes(i)) return i;
  return taken.length % AVATAR_COUNT;
}

/** The quick reactions a player can send at the table. Anything else is refused. */
export const REACTIONS = ['👍', '😂', '😮', '😬', '🔥', '👏'] as const;
export type Reaction = (typeof REACTIONS)[number];
/** How long a reaction stays over a seat. */
export const REACTION_SHOW_MS = 2_000;
/** Server-side limits per player: one reaction a second, and at most a burst within a window. */
export const REACTION_MIN_GAP_MS = 1_000;
export const REACTION_BURST = { count: 5, windowMs: 10_000 } as const;

export function isReaction(value: unknown): value is Reaction {
  return (REACTIONS as readonly unknown[]).includes(value);
}

/** Uppercases and strips anything outside the code alphabet ("ab c-d2" → "ABCD2"). */
export function normalizeRoomCode(input: string): string {
  return [...input.toUpperCase()].filter((c) => ROOM_CODE_ALPHABET.includes(c)).join('');
}

export function isValidRoomCode(code: string): boolean {
  return code.length === ROOM_CODE_LENGTH && normalizeRoomCode(code) === code;
}

/** Trims, collapses spaces and caps the length. Returns '' for a blank name. */
export function cleanName(input: string): string {
  return input.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
}

// ---------------------------------------------------------------------------
// What a player sees of a room

export interface SeatView {
  readonly id: PlayerId;
  readonly name: string;
  readonly kind: 'human' | 'bot';
  /** Which avatar to draw, 0 to AVATAR_COUNT - 1. */
  readonly avatar: number;
  /** Set for bots. */
  readonly botLevel: BotLevel | null;
  readonly connected: boolean;
  /** A human seat being played by a bot after its player was away too long. */
  readonly botControlled: boolean;
}

export interface RoomView {
  readonly code: string;
  /** Your player id in this room. */
  readonly you: PlayerId;
  readonly hostId: PlayerId;
  readonly locked: boolean;
  readonly status: 'lobby' | 'playing';
  readonly config: RuleConfig;
  readonly seats: readonly SeatView[];
  /** Your view of the match, while one is on. */
  readonly game: PlayerView | null;
  /** Goes up with every match dealt in this room (a rematch included); 0 before the first. */
  readonly matchNumber: number;
  readonly log: readonly LogEntry[];
  /** Between rounds: who has tapped Ready. The next deal waits for every connected person, or the countdown. */
  readonly ready: readonly PlayerId[];
  /**
   * How long ago the current turn (or the round-end pause) began, when the server sent this.
   * Clients add it to their own clock, so clock differences between devices don't matter.
   */
  readonly turnElapsedMs: number;
}

/** A game move as a client sends it. The server fills in who made it. */
export type ClientAction =
  | { readonly type: 'SHOW' }
  | { readonly type: 'DROP'; readonly cardIds: readonly string[] }
  | { readonly type: 'DRAW'; readonly source: 'closed' }
  | { readonly type: 'DRAW'; readonly source: 'open'; readonly cardId: string }
  | { readonly type: 'REENTER' };

/** The host's room settings. Changes are partial; leave out what doesn't change. */
export interface RoomUpdate {
  readonly config?: Partial<RuleConfig>;
  readonly locked?: boolean;
}

// ---------------------------------------------------------------------------
// Socket.io events

export type Ack<T extends object = object> =
  ({ readonly ok: true } & T) | { readonly ok: false; readonly error: string };

type Reply<T extends object = object> = (result: Ack<T>) => void;

export interface ClientToServerEvents {
  /** `token` is a secret the browser keeps for this tab, so a refresh can reclaim the seat. */
  'room:create': (
    p: { name: string; token: string; avatar?: number },
    reply: Reply<{ code: string }>,
  ) => void;
  'room:join': (
    p: { code: string; name: string; token: string; avatar?: number },
    reply: Reply,
  ) => void;
  /** Reclaim your seat after a refresh or a dropped connection. */
  'room:resume': (p: { code: string; token: string }, reply: Reply) => void;
  'room:leave': (reply: Reply) => void;
  // Host only:
  'room:update': (p: RoomUpdate, reply: Reply) => void;
  'room:addBot': (p: { level: BotLevel }, reply: Reply) => void;
  'room:setBotLevel': (p: { playerId: PlayerId; level: BotLevel }, reply: Reply) => void;
  /** Removes a bot or a player (in the lobby), or hands a disconnected player's seat to a bot. */
  'room:kick': (p: { playerId: PlayerId }, reply: Reply) => void;
  'room:transferHost': (p: { playerId: PlayerId }, reply: Reply) => void;
  'game:start': (reply: Reply) => void;
  'game:backToLobby': (reply: Reply) => void;
  /** After a match: deal a new one with the same seats and rules. */
  'game:rematch': (reply: Reply) => void;
  // Anyone seated:
  /** Between rounds: you're ready. Deals once every connected person is, or when the countdown ends. */
  'game:nextRound': (reply: Reply) => void;
  'game:action': (action: ClientAction, reply: Reply) => void;
  /** A quick reaction for everyone at the table. Rate limited; never stored in the move log. */
  'room:react': (p: { emoji: Reaction }, reply: Reply) => void;
}

export interface ServerToClientEvents {
  /** Sent after every change, personalised for each player. */
  'room:state': (room: RoomView) => void;
  /** You no longer have a seat here. */
  'room:removed': (p: { reason: RemovedReason }) => void;
  /** Someone at your table (you included) reacted. */
  'room:reaction': (p: { playerId: PlayerId; emoji: Reaction }) => void;
}

/**
 * Why a player lost their seat: the host removed them, the room closed, or the same seat was
 * opened in another tab (a duplicated tab shares its session).
 */
export type RemovedReason = 'kicked' | 'closed' | 'replaced';

/** Turns a client's move into an engine action, filling in who made it. */
export function toEngineAction(move: ClientAction, playerId: PlayerId): Action {
  switch (move.type) {
    case 'DROP':
      return { type: 'DROP', playerId, cardIds: move.cardIds };
    case 'DRAW':
      return move.source === 'open'
        ? { type: 'DRAW', playerId, source: 'open', cardId: move.cardId }
        : { type: 'DRAW', playerId, source: 'closed' };
    case 'SHOW':
      return { type: 'SHOW', playerId };
    case 'REENTER':
      return { type: 'REENTER', playerId };
  }
}
