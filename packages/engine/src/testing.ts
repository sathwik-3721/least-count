// Test helpers. Not exported from index.ts.
import { DEFAULT_RULES, type RuleConfig } from './RuleConfig';
import type {
  Card,
  DropGroup,
  GameState,
  Phase,
  PlayerId,
  PlayerState,
  Rank,
  StandardCard,
  Suit,
} from './types';

let counter = 0;

const RANK_BY_LABEL: Record<string, Rank> = { A: 1, J: 11, Q: 12, K: 13 };

/** `card('4S')`, `card('10H')`, `card('KD')`, `card('JK')` (printed joker). Each call gets a new id. */
export function card(label: string): Card {
  counter++;
  if (label === 'JK') return { kind: 'joker', id: `t${counter}-JK` };
  const suit = label.slice(-1) as Suit;
  const rankText = label.slice(0, -1);
  const rank = RANK_BY_LABEL[rankText] ?? (Number(rankText) as Rank);
  if (!['S', 'H', 'D', 'C'].includes(suit) || !(rank >= 1 && rank <= 13)) {
    throw new Error(`Bad card label ${label}`);
  }
  return { kind: 'standard', id: `t${counter}-${label}`, suit, rank };
}

export function cards(...labels: string[]): Card[] {
  return labels.map(card);
}

export interface Scenario {
  /** Seat order → hand labels. */
  hands: Record<PlayerId, string[]>;
  openJoker?: string;
  /** Bottom to top. `null` owner = dealer's start card. Default: one start card `2C`. */
  openPile?: [PlayerId | null, string[]][];
  /** Bottom to top (the last label is drawn first). Default: 20 filler cards. */
  closed?: string[];
  current?: PlayerId;
  phase?: Phase;
  config?: Partial<RuleConfig>;
  scores?: Record<PlayerId, number>;
  eliminated?: PlayerId[];
  reentriesUsed?: Record<PlayerId, number>;
  dealerId?: PlayerId;
  turnNumber?: number;
}

/** Builds an exact mid-round state, for rule tests that need specific hands. */
export function scenario(s: Scenario): GameState {
  const ids = Object.keys(s.hands);
  const players: PlayerState[] = ids.map((id) => ({
    id,
    name: id.toUpperCase(),
    hand: cards(...s.hands[id]!),
    score: s.scores?.[id] ?? 0,
    status: s.eliminated?.includes(id) ? 'eliminated' : 'active',
    reentriesUsed: s.reentriesUsed?.[id] ?? 0,
  }));
  const openPile: DropGroup[] = (s.openPile ?? [[null, ['2C']]]).map(([playerId, labels]) => ({
    playerId,
    cards: cards(...labels),
  }));
  const filler = Array.from({ length: 20 }, (_, i) => `${(i % 9) + 2}D`);
  return {
    config: { ...DEFAULT_RULES, ...s.config },
    players,
    phase: s.phase ?? 'AWAITING_ACTION',
    currentPlayerId: s.current ?? ids[0]!,
    round: {
      number: 1,
      dealerId: s.dealerId ?? ids[ids.length - 1]!,
      closedPile: cards(...(s.closed ?? filler)),
      openPile,
      openJoker: card(s.openJoker ?? 'QS') as StandardCard,
      turnNumber: s.turnNumber ?? 2,
    },
    lastRoundResult: null,
    winnerId: null,
    rngState: 12345,
  };
}

/** Every card id in the state (hands, closed pile, open pile and the Open Joker). */
export function allCardIds(state: GameState): string[] {
  return [
    ...state.players.flatMap((p) => p.hand.map((c) => c.id)),
    ...state.round.closedPile.map((c) => c.id),
    ...state.round.openPile.flatMap((g) => g.cards.map((c) => c.id)),
    state.round.openJoker.id,
  ];
}

export function labelsOf(hand: readonly Card[]): string[] {
  return hand.map((c) =>
    c.kind === 'joker'
      ? 'JK'
      : `${({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' } as Record<number, string>)[c.rank] ?? c.rank}${c.suit}`,
  );
}

export function handOf(state: GameState, id: PlayerId): Card[] {
  return [...state.players.find((p) => p.id === id)!.hand];
}

export function idsOf(hand: readonly Card[], ...labels: string[]): string[] {
  const pool = [...hand];
  const remaining = labelsOf(pool);
  return labels.map((label) => {
    const i = remaining.indexOf(label);
    if (i < 0) throw new Error(`${label} not in hand ${remaining.join(' ')}`);
    remaining.splice(i, 1, '');
    return pool[i]!.id;
  });
}
