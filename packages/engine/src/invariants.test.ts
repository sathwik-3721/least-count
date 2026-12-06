import { describe, expect, it } from 'vitest';
import { rankKey } from './deck';
import { applyAction, canShow, createMatch, getPickableCards } from './LeastCountEngine';
import { MAX_REENTRIES, RULE_OPTIONS, type RuleConfig } from './RuleConfig';
import { randomInt, seedRng, type RngState } from './rng';
import { allCardIds } from './testing';
import type { Action, GameState } from './types';

/** Picks a random legal action. Uses the seeded RNG so failures are reproducible. */
function randomAction(state: GameState, rng: RngState): [Action, RngState] {
  let r: number;
  const roll = (n: number) => {
    [r, rng] = randomInt(rng, n);
    return r;
  };

  if (state.phase === 'ROUND_END') {
    const eligible = state.players.filter(
      (p) => state.config.reentry && p.status === 'eliminated' && p.reentriesUsed < MAX_REENTRIES,
    );
    if (eligible.length > 0 && roll(2) === 0) {
      return [{ type: 'REENTER', playerId: eligible[roll(eligible.length)]!.id }, rng];
    }
    return [{ type: 'NEXT_ROUND' }, rng];
  }

  const playerId = state.currentPlayerId!;
  if (roll(20) === 0) return [{ type: 'TIMEOUT', playerId }, rng];

  if (state.phase === 'AWAITING_DRAW') {
    const pickable = getPickableCards(state);
    if (state.round.closedPile.length === 0 || (pickable.length > 0 && roll(3) === 0)) {
      return [
        { type: 'DRAW', playerId, source: 'open', cardId: pickable[roll(pickable.length)]!.id },
        rng,
      ];
    }
    return [{ type: 'DRAW', playerId, source: 'closed' }, rng];
  }

  const hand = state.players.find((p) => p.id === playerId)!.hand;
  if (hand.length === 0 || (canShow(state, playerId) && roll(3) === 0)) {
    return [{ type: 'SHOW', playerId }, rng];
  }
  const first = hand[roll(hand.length)]!;
  const sameRank = hand.filter((c) => rankKey(c) === rankKey(first));
  const cardIds = roll(2) === 0 ? sameRank.map((c) => c.id) : [first.id];
  return [{ type: 'DROP', playerId, cardIds }, rng];
}

function randomConfig(rng: RngState): [Partial<RuleConfig>, RngState] {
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
function findViolation(state: GameState, expectedIds: Set<string>): string | null {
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
  return null;
}

/** Plays a whole match with random legal moves. Returns the action log and final state. */
function playRandomMatch(seed: number, maxSteps = 1500) {
  const [n, afterCount] = randomInt(seedRng(seed * 7919 + 1), 7);
  const [config, afterConfig] = randomConfig(afterCount);
  let rng = afterConfig;
  const players = Array.from({ length: n + 2 }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));

  let state = createMatch({ players, config, seed });
  let deckIds = new Set(allCardIds(state));
  const log: Action[] = [];

  for (let step = 0; step < maxSteps && state.phase !== 'MATCH_END'; step++) {
    let action: Action;
    [action, rng] = randomAction(state, rng);
    const result = applyAction(state, action);
    if (!result.ok) {
      throw new Error(
        `seed ${seed} step ${step}: ${action.type} rejected: ${result.error.message}`,
      );
    }
    if (result.state.round.number !== state.round.number)
      deckIds = new Set(allCardIds(result.state));
    state = result.state;
    log.push(action);
    const violation = findViolation(state, deckIds);
    if (violation) throw new Error(`seed ${seed} step ${step} (${action.type}): ${violation}`);
  }
  return { players, config, log, state };
}

describe('engine invariants (random legal play)', () => {
  it('120 random matches never lose or duplicate a card and never reject a legal move', () => {
    let finished = 0;
    for (let seed = 0; seed < 120; seed++) {
      if (playRandomMatch(seed).state.phase === 'MATCH_END') finished++;
    }
    // Random play rarely gets a hand under 5, but Open Show and high limits finish plenty of matches.
    expect(finished).toBeGreaterThan(20);
  }, 30_000);

  it('replaying the same seed and actions gives the identical state', () => {
    for (const seed of [3, 17, 42]) {
      const { players, config, log, state } = playRandomMatch(seed, 600);
      let replay = createMatch({ players, config, seed });
      for (const action of log) {
        const r = applyAction(replay, action);
        if (!r.ok) throw new Error(r.error.message);
        replay = r.state;
      }
      expect(replay).toEqual(state);
    }
  });

  it('does not mutate the input state', () => {
    const state = createMatch({
      players: [
        { id: 'a', name: 'A' },
        { id: 'b', name: 'B' },
      ],
      seed: 8,
    });
    const snapshot = JSON.stringify(state);
    applyAction(state, { type: 'DROP', playerId: 'a', cardIds: [state.players[0]!.hand[0]!.id] });
    applyAction(state, { type: 'TIMEOUT', playerId: 'a' });
    expect(JSON.stringify(state)).toBe(snapshot);
  });
});
