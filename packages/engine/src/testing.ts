// Test helpers. Not exported from index.ts.
import { rankKey } from './deck';
import { DEFAULT_RULES, RULE_OPTIONS, type RuleConfig } from './RuleConfig';
import { BOT_LEVELS, type BotLevel } from './BotPlayer';
import { randomInt, seedRng, type RngState } from './rng';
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
  /** Labels of cards in each hand that everyone knows (as if picked from the open pile). */
  known?: Record<PlayerId, string[]>;
}

/** Builds an exact mid-round state, for rule tests that need specific hands. */
export function scenario(s: Scenario): GameState {
  const ids = Object.keys(s.hands);
  const players: PlayerState[] = ids.map((id) => {
    const hand = cards(...s.hands[id]!);
    const knownIds = new Set(idsOf(hand, ...(s.known?.[id] ?? [])));
    return {
      id,
      name: id.toUpperCase(),
      hand,
      knownCards: hand.filter((c) => knownIds.has(c.id)),
      score: s.scores?.[id] ?? 0,
      status: s.eliminated?.includes(id) ? 'eliminated' : 'active',
      reentriesUsed: s.reentriesUsed?.[id] ?? 0,
    };
  });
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
    roundHistory: [],
    winnerId: null,
    rngState: seedRng(12345),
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

export function randomConfig(rng: RngState): [Partial<RuleConfig>, RngState] {
  const config: Record<string, unknown> = {};
  for (const [key, options] of Object.entries(RULE_OPTIONS)) {
    let i: number;
    [i, rng] = randomInt(rng, options.length);
    config[key] = options[i];
  }
  return [config as Partial<RuleConfig>, rng];
}

/**
 * Checked after every action, so it uses plain checks instead of `expect` (which is far too slow
 * for ~1M calls). Returns a description of the first broken invariant, or null.
 */
export function findViolation(state: GameState, expectedIds: Set<string>): string | null {
  // No card is ever lost or duplicated.
  const ids = allCardIds(state);
  if (ids.length !== expectedIds.size) return `card count ${ids.length} ≠ ${expectedIds.size}`;
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) return `duplicate card ${id}`;
    if (!expectedIds.has(id)) return `unknown card ${id}`;
    seen.add(id);
  }

  // Every open-pile group is non-empty and single-rank.
  for (const g of state.round.openPile) {
    if (g.cards.length === 0) return 'empty open-pile group';
    const key = rankKey(g.cards[0]!);
    if (g.cards.some((c) => rankKey(c) !== key)) return 'mixed-rank open-pile group';
  }

  const active = state.players.filter((p) => p.status === 'active');
  if (state.phase === 'AWAITING_ACTION' || state.phase === 'AWAITING_DRAW') {
    if (!active.some((p) => p.id === state.currentPlayerId)) return 'current player is not active';
    if (active.length < 2) return 'play continues with fewer than 2 active players';
  }
  if (state.phase !== 'MATCH_END') {
    const over = active.find((p) => p.score >= state.config.eliminationScore);
    if (over) return `${over.id} is active at ${over.score}`;
  } else if (active.length !== 1 || state.winnerId !== active[0]!.id) {
    return 'match ended without exactly one active winner';
  }

  // The score history has one entry per finished round, and agrees with every score.
  const history = state.roundHistory;
  const roundOver = state.phase === 'ROUND_END' || state.phase === 'MATCH_END';
  const finished = roundOver ? state.round.number : state.round.number - 1;
  if (history.length !== finished || history.some((r, i) => r.roundNumber !== i + 1)) {
    return `score history has ${history.length} rounds, expected ${finished}`;
  }
  for (const p of state.players) {
    let score = 0;
    for (const r of history) {
      score = r.players.find((e) => e.playerId === p.id)?.scoreAfter ?? score;
      score = r.reentries.find((e) => e.playerId === p.id)?.score ?? score;
    }
    if (score !== p.score) return `score history says ${p.id} has ${score}, not ${p.score}`;
  }
  return null;
}

/** A random table for bot simulations: 2–8 bots of random levels with random host settings. */
export function randomTable(seed: number): {
  bots: { id: string; level: BotLevel }[];
  config: Partial<RuleConfig>;
} {
  const [count, afterCount] = randomInt(seedRng(seed * 104729 + 7), 7);
  let rng = afterCount;
  const bots = Array.from({ length: count + 2 }, (_, i) => {
    let level: number;
    [level, rng] = randomInt(rng, BOT_LEVELS.length);
    return { id: `bot${i}`, level: BOT_LEVELS[level]! };
  });
  const [config] = randomConfig(rng);
  return { bots, config };
}
