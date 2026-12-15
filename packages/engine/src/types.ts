import type { RuleConfig } from './RuleConfig';
import type { RngState } from './rng';

export type Suit = 'S' | 'H' | 'D' | 'C';

/** Ace = 1, Jack = 11, Queen = 12, King = 13. */
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export interface StandardCard {
  readonly kind: 'standard';
  /** Unique across every deck in play, e.g. `1-H12` (deck 1, Queen of Hearts). */
  readonly id: string;
  readonly suit: Suit;
  readonly rank: Rank;
}

/** A printed joker. Always worth 0. */
export interface JokerCard {
  readonly kind: 'joker';
  readonly id: string;
}

export type Card = StandardCard | JokerCard;

/** Cards are grouped by rank for drops and matching. Printed jokers form their own group. */
export type RankKey = Rank | 'JOKER';

export type PlayerId = string;

/** One drop on the open pile: the cards a single player put down in one turn. */
export interface DropGroup {
  /** `null` for the dealer's starting open card. */
  readonly playerId: PlayerId | null;
  /** Non-empty, and every card has the same rank. */
  readonly cards: readonly Card[];
}

export type PlayerStatus = 'active' | 'eliminated';

export interface PlayerState {
  readonly id: PlayerId;
  readonly name: string;
  /** Empty for eliminated players. */
  readonly hand: readonly Card[];
  /**
   * Cards in this player's hand that everyone knows about: ones they took from the open pile this
   * round and haven't dropped since. Public information (shown in every PlayerView).
   */
  readonly knownCards: readonly Card[];
  /** Cumulative match score. */
  readonly score: number;
  readonly status: PlayerStatus;
  readonly reentriesUsed: number;
}

export type Phase =
  /** The current player may SHOW (start of turn only) or DROP. */
  | 'AWAITING_ACTION'
  /** The current player has dropped without a match and must DRAW. */
  | 'AWAITING_DRAW'
  /** Someone called Show; scores are in `lastRoundResult`. Waiting for NEXT_ROUND (or REENTER). */
  | 'ROUND_END'
  | 'MATCH_END';

export interface RoundState {
  readonly number: number;
  readonly dealerId: PlayerId;
  /** Face-down draw pile. The **last** element is the top card. */
  readonly closedPile: readonly Card[];
  /** Face-up discard pile. The **last** group is the most recent drop. */
  readonly openPile: readonly DropGroup[];
  /** Revealed under the closed pile. Its rank is worth 0 this round. Out of play. */
  readonly openJoker: StandardCard;
  /** 1 on the first turn of the round. */
  readonly turnNumber: number;
  /** The last turn on which a tied Show was turned down (`tiedShowContinues`). No second try that turn. */
  readonly tiedShowTurn?: number;
}

export type ShowOutcome = 'good' | 'bad';

export interface PlayerRoundResult {
  readonly playerId: PlayerId;
  readonly hand: readonly Card[];
  readonly handTotal: number;
  /** Points added this round (0, the hand total, or the Wrong Show penalty). */
  readonly points: number;
  readonly scoreAfter: number;
  /** True if this round pushed the player to the elimination score. */
  readonly eliminated: boolean;
}

export interface RoundResult {
  readonly roundNumber: number;
  readonly callerId: PlayerId;
  readonly outcome: ShowOutcome;
  readonly openJoker: StandardCard;
  /** One entry per player who played the round, in seat order. */
  readonly players: readonly PlayerRoundResult[];
}

/**
 * One finished round, for the score history: what each player scored, without the hands, so it
 * stays small enough to send with every view.
 */
export interface RoundSummary {
  readonly roundNumber: number;
  readonly callerId: PlayerId;
  readonly outcome: ShowOutcome;
  /** One entry per player who played the round, in seat order. */
  readonly players: readonly {
    readonly playerId: PlayerId;
    readonly points: number;
    readonly scoreAfter: number;
    readonly eliminated: boolean;
  }[];
  /** Players who re-entered after this round, and the score they came back on. */
  readonly reentries: readonly { readonly playerId: PlayerId; readonly score: number }[];
}

/**
 * The complete, authoritative game state. Plain serializable data.
 * Never send this to a client: use `getPlayerView` instead, which hides hands, deck order and RNG.
 */
export interface GameState {
  readonly config: RuleConfig;
  /** Seat order. Play passes to the next active player in this order. */
  readonly players: readonly PlayerState[];
  readonly phase: Phase;
  /** `null` during ROUND_END and MATCH_END. */
  readonly currentPlayerId: PlayerId | null;
  readonly round: RoundState;
  readonly lastRoundResult: RoundResult | null;
  /** Every finished round of the match, oldest first. */
  readonly roundHistory: readonly RoundSummary[];
  readonly winnerId: PlayerId | null;
  /** Seeded RNG state. Same seed + same actions = same game. */
  readonly rngState: RngState;
}

export type Action =
  | { readonly type: 'SHOW'; readonly playerId: PlayerId }
  | { readonly type: 'DROP'; readonly playerId: PlayerId; readonly cardIds: readonly string[] }
  | { readonly type: 'DRAW'; readonly playerId: PlayerId; readonly source: 'closed' }
  | {
      readonly type: 'DRAW';
      readonly playerId: PlayerId;
      readonly source: 'open';
      /** Must be one of the cards the previous player dropped. */
      readonly cardId: string;
    }
  /** The turn timer ran out for this player. */
  | { readonly type: 'TIMEOUT'; readonly playerId: PlayerId }
  /** An eliminated player buys back in during ROUND_END (only when Re-entry is on). */
  | { readonly type: 'REENTER'; readonly playerId: PlayerId }
  | { readonly type: 'NEXT_ROUND' };

export type EngineErrorCode =
  | 'MATCH_OVER'
  | 'WRONG_PHASE'
  | 'NOT_YOUR_TURN'
  | 'UNKNOWN_PLAYER'
  | 'SHOW_NOT_ALLOWED'
  | 'EMPTY_DROP'
  | 'CARD_NOT_IN_HAND'
  | 'DUPLICATE_CARD'
  | 'MIXED_RANKS'
  | 'MUST_SHOW'
  | 'CARD_NOT_PICKABLE'
  | 'CLOSED_PILE_EMPTY'
  | 'REENTRY_NOT_ALLOWED';

export interface EngineError {
  readonly code: EngineErrorCode;
  readonly message: string;
}

export type ActionResult =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly error: EngineError };
