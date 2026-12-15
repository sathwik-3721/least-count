import { describe, expect, it } from 'vitest';
import {
  applyAction,
  canShow,
  createMatch,
  getPickableCards,
  isMatchingDrop,
} from './LeastCountEngine';
import { getPlayerView } from './PlayerView';
import { DEFAULT_RULES, resolveRuleConfig } from './RuleConfig';
import { allCardIds, card, handOf, idsOf, labelsOf, scenario } from './testing';
import type { Action, EngineErrorCode, GameState } from './types';

const players = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}` }));

function act(state: GameState, action: Action): GameState {
  const result = applyAction(state, action);
  if (!result.ok) throw new Error(`${action.type} failed: ${result.error.message}`);
  return result.state;
}

function expectError(state: GameState, action: Action, code: EngineErrorCode) {
  const result = applyAction(state, action);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe(code);
}

describe('createMatch', () => {
  it.each([
    [2, 7, 54],
    [4, 5, 54],
    [5, 6, 108],
    [8, 7, 108],
  ] as const)('%i players, %i cards each, %i-card deck(s)', (n, perPlayer, deckSize) => {
    const state = createMatch({
      players: players(n),
      seed: 1,
      config: { cardsPerPlayer: perPlayer },
    });
    for (const p of state.players) expect(p.hand).toHaveLength(perPlayer);
    expect(state.round.openPile).toHaveLength(1);
    expect(state.round.openPile[0]!.playerId).toBeNull();
    expect(state.round.openPile[0]!.cards).toHaveLength(1);
    expect(state.round.openJoker.kind).toBe('standard');
    const ids = allCardIds(state);
    expect(ids).toHaveLength(deckSize);
    expect(new Set(ids).size).toBe(deckSize);
  });

  it('starts with the player left of the dealer (the last seat deals by default)', () => {
    const state = createMatch({ players: players(3), seed: 1 });
    expect(state.round.dealerId).toBe('p3');
    expect(state.currentPlayerId).toBe('p1');
    expect(state.phase).toBe('AWAITING_ACTION');
  });

  it('is deterministic for a seed', () => {
    expect(createMatch({ players: players(4), seed: 99 })).toEqual(
      createMatch({ players: players(4), seed: 99 }),
    );
    expect(createMatch({ players: players(4), seed: 99 })).not.toEqual(
      createMatch({ players: players(4), seed: 100 }),
    );
  });

  it('never uses a printed joker as the Open Joker', () => {
    for (let seed = 0; seed < 300; seed++) {
      expect(createMatch({ players: players(2), seed }).round.openJoker.kind).toBe('standard');
    }
  });

  it('rejects bad setups', () => {
    expect(() => createMatch({ players: players(1), seed: 1 })).toThrow(RangeError);
    expect(() => createMatch({ players: players(9), seed: 1 })).toThrow(RangeError);
    expect(() =>
      createMatch({
        players: [
          { id: 'a', name: 'A' },
          { id: 'a', name: 'B' },
        ],
        seed: 1,
      }),
    ).toThrow(RangeError);
    expect(() =>
      createMatch({ players: players(2), seed: 1, config: { showLimit: 6 as never } }),
    ).toThrow(RangeError);
  });

  it('rejects built-in object keys as rules', () => {
    for (const config of [
      { toString: 'x' },
      { hasOwnProperty: 5 },
      JSON.parse('{"__proto__":{}}'),
    ]) {
      expect(() => resolveRuleConfig(config as never)).toThrow('Unknown rule');
    }
  });
});

describe('turn validation', () => {
  const s = scenario({ hands: { a: ['4S', '9H'], b: ['5C'] } });

  it('rejects moves out of turn, from unknown players, or in the wrong phase', () => {
    expectError(
      s,
      { type: 'DROP', playerId: 'b', cardIds: idsOf(handOf(s, 'b'), '5C') },
      'NOT_YOUR_TURN',
    );
    expectError(s, { type: 'SHOW', playerId: 'zz' }, 'UNKNOWN_PLAYER');
    expectError(s, { type: 'DRAW', playerId: 'a', source: 'closed' }, 'WRONG_PHASE');
    expectError(s, { type: 'NEXT_ROUND' }, 'WRONG_PHASE');
  });
});

describe('tied Show (tiedShowContinues)', () => {
  const show = { type: 'SHOW', playerId: 'a' } as const;
  const tied = (hands: Record<string, string[]>, tiedShowContinues = true) =>
    scenario({ hands, config: { tiedShowContinues } });

  it('is a Bad Show when the rule is off (the default)', () => {
    expect(DEFAULT_RULES.tiedShowContinues).toBe(false);
    const after = act(tied({ a: ['4S'], b: ['4H'] }, false), show);
    expect(after.lastRoundResult?.outcome).toBe('bad');
  });

  it('scores nothing and makes the caller drop before another Show', () => {
    const s = tied({ a: ['3S', 'AS'], b: ['4H'], c: ['9D'] });
    const after = act(s, show);
    expect(after).toEqual({ ...s, round: { ...s.round, tiedShowTurn: s.round.turnNumber } });
    expect(canShow(after, 'a')).toBe(false);
    expectError(after, show, 'SHOW_NOT_ALLOWED');

    const dropped = act(after, {
      type: 'DROP',
      playerId: 'a',
      cardIds: idsOf(handOf(after, 'a'), '3S'),
    });
    const next = act(dropped, { type: 'DRAW', playerId: 'a', source: 'closed' });
    expect(canShow(next, 'b')).toBe(true); // the block lasts only for that turn
  });

  it('is still a Bad Show when someone is lower, or the caller has no card to drop', () => {
    for (const hands of [
      { a: ['4S'], b: ['4H'], c: ['2D'] },
      { a: [], b: ['JK'] },
    ]) {
      expect(act(tied(hands), show).lastRoundResult?.outcome).toBe('bad');
    }
  });
});

describe('SHOW', () => {
  it('is allowed at the start of a turn when the total is within the limit', () => {
    const s = scenario({ hands: { a: ['2S', '3H'], b: ['KC'] } });
    expect(canShow(s, 'a')).toBe(true);
    const after = act(s, { type: 'SHOW', playerId: 'a' });
    expect(after.phase).toBe('ROUND_END');
    expect(after.currentPlayerId).toBeNull();
    expect(after.lastRoundResult?.outcome).toBe('good');
  });

  it('is rejected above the Show limit', () => {
    const s = scenario({ hands: { a: ['2S', '4H'], b: ['KC'] } });
    expect(canShow(s, 'a')).toBe(false);
    expectError(s, { type: 'SHOW', playerId: 'a' }, 'SHOW_NOT_ALLOWED');
  });

  it.each([
    [3, ['AS', '2H'], true],
    [3, ['2S', '2H'], false],
    [7, ['3S', '4H'], true],
    [10, ['5S', '6H'], false],
    ['any', ['KS', 'KH'], true],
  ] as const)('limit %s with %o → allowed %s', (limit, hand, allowed) => {
    const s = scenario({ hands: { a: [...hand], b: ['AC'] }, config: { showLimit: limit } });
    expect(canShow(s, 'a')).toBe(allowed);
  });

  it('is not allowed mid-turn (after dropping)', () => {
    const s = scenario({ hands: { a: ['2S', '3H'], b: ['KC'] } });
    const dropped = act(s, { type: 'DROP', playerId: 'a', cardIds: idsOf(handOf(s, 'a'), '3H') });
    expect(dropped.phase).toBe('AWAITING_DRAW');
    expectError(dropped, { type: 'SHOW', playerId: 'a' }, 'WRONG_PHASE');
  });

  it('counts the Open Joker rank and printed jokers as 0', () => {
    const s = scenario({ hands: { a: ['QH', 'JK', '5C'], b: ['AC', 'AD'] }, openJoker: 'QS' });
    expect(canShow(s, 'a')).toBe(true);
  });

  it('adds round points to match scores and records the result', () => {
    const s = scenario({
      hands: { a: ['AS'], b: ['KD', '9C'], c: ['3H'] },
      scores: { a: 50, b: 10, c: 0 },
    });
    const after = act(s, { type: 'SHOW', playerId: 'a' });
    expect(after.players.map((p) => p.score)).toEqual([50, 29, 3]);
    expect(after.lastRoundResult!.players.map((p) => p.points)).toEqual([0, 19, 3]);
  });
});

describe('DROP', () => {
  const s = scenario({
    hands: { a: ['8S', '8H', '8D', 'KC', 'JK', 'JK'], b: ['2C'] },
    openPile: [
      [null, ['3C']],
      ['b', ['5H']],
    ],
  });

  it('drops one card or several of the same rank', () => {
    const after = act(s, {
      type: 'DROP',
      playerId: 'a',
      cardIds: idsOf(handOf(s, 'a'), '8S', '8H', '8D'),
    });
    expect(labelsOf(handOf(after, 'a'))).toEqual(['KC', 'JK', 'JK']);
    expect(after.round.openPile.at(-1)).toMatchObject({ playerId: 'a' });
    expect(after.round.openPile.at(-1)!.cards).toHaveLength(3);
    expect(after.phase).toBe('AWAITING_DRAW');
  });

  it('allows two printed jokers together', () => {
    const after = act(s, {
      type: 'DROP',
      playerId: 'a',
      cardIds: idsOf(handOf(s, 'a'), 'JK', 'JK'),
    });
    expect(after.phase).toBe('AWAITING_DRAW');
  });

  it('rejects mixed ranks, empty drops, duplicates and cards not in hand', () => {
    const hand = handOf(s, 'a');
    expectError(
      s,
      { type: 'DROP', playerId: 'a', cardIds: idsOf(hand, '8S', 'KC') },
      'MIXED_RANKS',
    );
    expectError(s, { type: 'DROP', playerId: 'a', cardIds: [] }, 'EMPTY_DROP');
    const [id] = idsOf(hand, '8S');
    expectError(s, { type: 'DROP', playerId: 'a', cardIds: [id!, id!] }, 'DUPLICATE_CARD');
    expectError(s, { type: 'DROP', playerId: 'a', cardIds: ['nope'] }, 'CARD_NOT_IN_HAND');
  });

  it('with an empty hand the only move is Show', () => {
    const empty = scenario({ hands: { a: [], b: ['2C'] } });
    expectError(empty, { type: 'DROP', playerId: 'a', cardIds: ['x'] }, 'MUST_SHOW');
    expect(canShow(empty, 'a')).toBe(true);
  });
});

describe('matching drop (no draw)', () => {
  it('matching the previous player’s drop skips the draw and passes play', () => {
    // Player B dropped a 4. A drops two 4s and does not draw.
    const s = scenario({
      hands: { a: ['4S', '4D', 'KC'], b: ['2C'] },
      openPile: [
        [null, ['9C']],
        ['b', ['4H']],
      ],
    });
    expect(isMatchingDrop(s, card('4C'))).toBe(true);
    const after = act(s, {
      type: 'DROP',
      playerId: 'a',
      cardIds: idsOf(handOf(s, 'a'), '4S', '4D'),
    });
    expect(labelsOf(handOf(after, 'a'))).toEqual(['KC']);
    expect(after.phase).toBe('AWAITING_ACTION');
    expect(after.currentPlayerId).toBe('b');
    expect(after.round.closedPile).toHaveLength(s.round.closedPile.length);
  });

  it('applies against the dealer’s start card on the first turn', () => {
    const s = scenario({
      hands: { a: ['4S', 'KC'], b: ['2C'] },
      openPile: [[null, ['4H']]],
      turnNumber: 1,
    });
    expect(isMatchingDrop(s, card('4C'))).toBe(true);
    const after = act(s, { type: 'DROP', playerId: 'a', cardIds: idsOf(handOf(s, 'a'), '4S') });
    expect(labelsOf(handOf(after, 'a'))).toEqual(['KC']);
    expect(after.phase).toBe('AWAITING_ACTION');
    expect(after.currentPlayerId).toBe('b');
    expect(after.round.closedPile).toHaveLength(s.round.closedPile.length);
  });

  it('a non-matching first-turn drop against the start card still draws', () => {
    const s = scenario({
      hands: { a: ['5S', 'KC'], b: ['2C'] },
      openPile: [[null, ['4H']]],
      turnNumber: 1,
    });
    expect(isMatchingDrop(s, card('5C'))).toBe(false);
    const after = act(s, { type: 'DROP', playerId: 'a', cardIds: idsOf(handOf(s, 'a'), '5S') });
    expect(after.phase).toBe('AWAITING_DRAW');
  });

  it('a different rank is not a match', () => {
    const s = scenario({
      hands: { a: ['5S', 'KC'], b: ['2C'] },
      openPile: [
        [null, ['9C']],
        ['b', ['4H']],
      ],
    });
    const after = act(s, { type: 'DROP', playerId: 'a', cardIds: idsOf(handOf(s, 'a'), '5S') });
    expect(after.phase).toBe('AWAITING_DRAW');
  });
});

describe('DRAW', () => {
  const base = scenario({
    hands: { a: ['5S', 'KC'], b: ['2C'], c: ['3C'] },
    openPile: [
      [null, ['9C']],
      ['c', ['7H', '7D']],
    ],
    closed: ['AD', '6H'],
  });
  const dropped = act(base, {
    type: 'DROP',
    playerId: 'a',
    cardIds: idsOf(handOf(base, 'a'), 'KC'),
  });

  it('from the closed pile takes the top card and passes play', () => {
    const after = act(dropped, { type: 'DRAW', playerId: 'a', source: 'closed' });
    expect(labelsOf(handOf(after, 'a'))).toEqual(['5S', '6H']);
    expect(after.currentPlayerId).toBe('b');
    expect(after.round.turnNumber).toBe(dropped.round.turnNumber + 1);
  });

  it('can take one of the previous player’s dropped cards; the rest stay', () => {
    expect(labelsOf(getPickableCards(dropped))).toEqual(['7H', '7D']);
    const [id] = idsOf(getPickableCards(dropped), '7D');
    const after = act(dropped, { type: 'DRAW', playerId: 'a', source: 'open', cardId: id! });
    expect(labelsOf(handOf(after, 'a'))).toEqual(['5S', '7D']);
    const pile = after.round.openPile;
    expect(labelsOf(pile.at(-2)!.cards)).toEqual(['7H']);
    expect(labelsOf(pile.at(-1)!.cards)).toEqual(['KC']);
  });

  it('cannot take back the card just dropped, or anything deeper in the pile', () => {
    const [own] = idsOf(dropped.round.openPile.at(-1)!.cards, 'KC');
    const [deep] = idsOf(dropped.round.openPile[0]!.cards, '9C');
    expectError(
      dropped,
      { type: 'DRAW', playerId: 'a', source: 'open', cardId: own! },
      'CARD_NOT_PICKABLE',
    );
    expectError(
      dropped,
      { type: 'DRAW', playerId: 'a', source: 'open', cardId: deep! },
      'CARD_NOT_PICKABLE',
    );
  });

  it('removes an emptied group after its only card is taken', () => {
    const s = scenario({
      hands: { a: ['5S', 'KC'], b: ['2C'] },
      openPile: [
        [null, ['9C']],
        ['b', ['6H']],
      ],
    });
    const d = act(s, { type: 'DROP', playerId: 'a', cardIds: idsOf(handOf(s, 'a'), 'KC') });
    const after = act(d, {
      type: 'DRAW',
      playerId: 'a',
      source: 'open',
      cardId: getPickableCards(d)[0]!.id,
    });
    expect(after.round.openPile.map((g) => labelsOf(g.cards))).toEqual([['9C'], ['KC']]);
  });

  it('may take the dealer’s start card on the first turn', () => {
    const s = scenario({
      hands: { a: ['5S', 'KC'], b: ['2C'] },
      openPile: [[null, ['3H']]],
      turnNumber: 1,
    });
    const d = act(s, { type: 'DROP', playerId: 'a', cardIds: idsOf(handOf(s, 'a'), 'KC') });
    expect(labelsOf(getPickableCards(d))).toEqual(['3H']);
  });
});

describe('reshuffle', () => {
  it('when the closed pile empties, keeps the top open drop and shuffles the rest into the closed pile', () => {
    const s = scenario({
      hands: { a: ['5S', 'KC'], b: ['2C'] },
      openPile: [
        [null, ['9C']],
        ['b', ['4H']],
        ['a', ['6D', '6S']],
        ['b', ['3H']],
      ],
      closed: ['AD'],
    });
    const d = act(s, { type: 'DROP', playerId: 'a', cardIds: idsOf(handOf(s, 'a'), 'KC') });
    const after = act(d, { type: 'DRAW', playerId: 'a', source: 'closed' });

    expect(after.round.openPile).toHaveLength(1);
    expect(labelsOf(after.round.openPile[0]!.cards)).toEqual(['KC']);
    expect(after.round.openPile[0]!.playerId).toBe('a');
    expect(labelsOf(after.round.closedPile).sort()).toEqual(['3H', '4H', '6D', '6S', '9C']);
    expect(new Set(allCardIds(after))).toEqual(new Set(allCardIds(s)));
  });
});

describe('TIMEOUT', () => {
  it('drops the highest-scoring card (jokers count as 0) and draws from the closed pile', () => {
    const s = scenario({
      hands: { a: ['QS', '9H', 'JK', '3C'], b: ['2C'] },
      openJoker: 'QD',
      closed: ['AD'],
    });
    const after = act(s, { type: 'TIMEOUT', playerId: 'a' });
    expect(labelsOf(handOf(after, 'a'))).toEqual(['QS', 'JK', '3C', 'AD']);
    expect(after.currentPlayerId).toBe('b');
  });

  it('follows the matching rule (no draw on a match)', () => {
    const s = scenario({
      hands: { a: ['9S', '2H'], b: ['2C'] },
      openPile: [
        [null, ['3C']],
        ['b', ['9D']],
      ],
    });
    const after = act(s, { type: 'TIMEOUT', playerId: 'a' });
    expect(labelsOf(handOf(after, 'a'))).toEqual(['2H']);
  });

  it('matches the dealer’s start card on the first turn too (no draw)', () => {
    const s = scenario({
      hands: { a: ['9S', '2H'], b: ['2C'] },
      openPile: [[null, ['9D']]],
      turnNumber: 1,
    });
    const after = act(s, { type: 'TIMEOUT', playerId: 'a' });
    expect(labelsOf(handOf(after, 'a'))).toEqual(['2H']);
    expect(after.currentPlayerId).toBe('b');
  });

  it('only draws if the player had already dropped', () => {
    const s = scenario({ hands: { a: ['9S', '2H'], b: ['2C'] }, closed: ['AD'] });
    const d = act(s, { type: 'DROP', playerId: 'a', cardIds: idsOf(handOf(s, 'a'), '9S') });
    const after = act(d, { type: 'TIMEOUT', playerId: 'a' });
    expect(labelsOf(handOf(after, 'a'))).toEqual(['2H', 'AD']);
  });

  it('calls Show for a player with an empty hand', () => {
    const s = scenario({ hands: { a: [], b: ['2C'] } });
    expect(act(s, { type: 'TIMEOUT', playerId: 'a' }).phase).toBe('ROUND_END');
  });
});

describe('elimination, rounds and match end', () => {
  it('eliminates players who reach the elimination score and skips them next round', () => {
    const s = scenario({
      hands: { a: ['AS'], b: ['KD', 'KH'], c: ['5H'] },
      scores: { a: 0, b: 190, c: 0 },
    });
    const ended = act(s, { type: 'SHOW', playerId: 'a' });
    expect(ended.players.find((p) => p.id === 'b')!.status).toBe('eliminated');
    expect(ended.lastRoundResult!.players.find((p) => p.playerId === 'b')!.eliminated).toBe(true);

    const next = act(ended, { type: 'NEXT_ROUND' });
    expect(next.round.number).toBe(2);
    expect(handOf(next, 'b')).toEqual([]);
    expect(handOf(next, 'a')).toHaveLength(7);
    expect(next.lastRoundResult).toEqual(ended.lastRoundResult);
  });

  it('rotates the dealer to the next active player each round', () => {
    const s = scenario({ hands: { a: ['AS'], b: ['KD'], c: ['5H'] }, dealerId: 'c' });
    const next = act(act(s, { type: 'SHOW', playerId: 'a' }), { type: 'NEXT_ROUND' });
    expect(next.round.dealerId).toBe('a');
    expect(next.currentPlayerId).toBe('b');
  });

  it('ends the match when one player is left', () => {
    const s = scenario({ hands: { a: ['AS'], b: ['KD', 'KH'] }, scores: { b: 190 } });
    const ended = act(s, { type: 'SHOW', playerId: 'a' });
    expect(ended.phase).toBe('MATCH_END');
    expect(ended.winnerId).toBe('a');
    expectError(ended, { type: 'NEXT_ROUND' }, 'MATCH_OVER');
  });

  it('a Bad Show penalty can eliminate the caller', () => {
    const s = scenario({ hands: { a: ['4S'], b: ['2H'], c: ['9C'] }, scores: { a: 180 } });
    const ended = act(s, { type: 'SHOW', playerId: 'a' });
    expect(ended.players[0]!.status).toBe('eliminated');
    expect(ended.players[0]!.score).toBe(205);
  });
});

describe('re-entry', () => {
  const setup = (reentry: boolean, reentriesUsed = 0) =>
    act(
      scenario({
        hands: { a: ['AS'], b: ['KD', 'KH'], c: ['5H'] },
        scores: { a: 30, b: 190, c: 60 },
        config: { reentry },
        reentriesUsed: { b: reentriesUsed },
      }),
      { type: 'SHOW', playerId: 'a' },
    );

  it('puts an eliminated player back at the highest active score', () => {
    const ended = setup(true);
    const back = act(ended, { type: 'REENTER', playerId: 'b' });
    const b = back.players.find((p) => p.id === 'b')!;
    expect(b.status).toBe('active');
    expect(b.score).toBe(65); // c: 60 + 5
    expect(b.reentriesUsed).toBe(1);
    // The score history records the round and, under it, the comeback.
    const round = back.roundHistory.at(-1)!;
    expect(round.players.find((p) => p.playerId === 'b')).toMatchObject({ eliminated: true });
    expect(round.reentries).toEqual([{ playerId: 'b', score: 65 }]);
  });

  it('is refused when off, when already used, or for an active player', () => {
    expectError(setup(false), { type: 'REENTER', playerId: 'b' }, 'REENTRY_NOT_ALLOWED');
    expectError(setup(true, 1), { type: 'REENTER', playerId: 'b' }, 'REENTRY_NOT_ALLOWED');
    expectError(setup(true), { type: 'REENTER', playerId: 'a' }, 'REENTRY_NOT_ALLOWED');
  });

  it('keeps the match open while someone could still re-enter', () => {
    const s = scenario({
      hands: { a: ['AS'], b: ['KD', 'KH'] },
      scores: { b: 190 },
      config: { reentry: true },
    });
    const ended = act(s, { type: 'SHOW', playerId: 'a' });
    expect(ended.phase).toBe('ROUND_END');
    // Nobody re-enters → NEXT_ROUND ends the match.
    const over = act(ended, { type: 'NEXT_ROUND' });
    expect(over.phase).toBe('MATCH_END');
    expect(over.winnerId).toBe('a');
  });
});

describe('getPlayerView', () => {
  const state = createMatch({ players: players(3), seed: 5 });
  const view = getPlayerView(state, 'p1');

  it('shows your own hand and only card counts for others', () => {
    expect(view.hand).toEqual(state.players[0]!.hand);
    expect(view.players.map((p) => p.cardCount)).toEqual([7, 7, 7]);
    const json = JSON.stringify(view);
    for (const other of state.players.slice(1)) {
      for (const c of other.hand) expect(json).not.toContain(`"${c.id}"`);
    }
  });

  it('hides the closed pile order and the RNG state', () => {
    const json = JSON.stringify(view);
    for (const c of state.round.closedPile) expect(json).not.toContain(`"${c.id}"`);
    expect(view).not.toHaveProperty('rngState');
    expect(view.closedCount).toBe(state.round.closedPile.length);
  });

  it('only lists pickable cards for the player whose turn it is', () => {
    const p1 = state.players[0]!;
    const dropped = act(state, { type: 'DROP', playerId: 'p1', cardIds: [p1.hand[0]!.id] });
    expect(getPlayerView(dropped, 'p1').pickableCards).toHaveLength(1);
    expect(getPlayerView(dropped, 'p2').pickableCards).toHaveLength(0);
  });

  it('tells only the caller about a tied Show', () => {
    const s = scenario({
      hands: { a: ['4S'], b: ['4H'] },
      config: { tiedShowContinues: true },
    });
    expect(getPlayerView(s, 'a').showTied).toBe(false);
    const after = act(s, { type: 'SHOW', playerId: 'a' });
    expect(getPlayerView(after, 'a').showTied).toBe(true);
    expect(getPlayerView(after, 'b').showTied).toBe(false);
  });

  describe('picked-up cards (showPickups)', () => {
    const withPickup = (showPickups: boolean) =>
      scenario({
        hands: { a: ['4S', 'KC'], b: ['5C', '3H', '9D'] },
        known: { b: ['5C', '3H'] },
        config: { showPickups },
      });
    const knownOf = (v: ReturnType<typeof getPlayerView>, id: string) =>
      labelsOf(v.players.find((p) => p.id === id)!.knownCards);

    it('defaults to hidden', () => {
      expect(DEFAULT_RULES.showPickups).toBe(false);
    });

    it('hidden: other players never receive them, not even in the raw view data', () => {
      const s = withPickup(false);
      const view = getPlayerView(s, 'a');
      expect(knownOf(view, 'b')).toEqual([]);
      const json = JSON.stringify(view);
      for (const c of handOf(s, 'b')) expect(json).not.toContain(`"${c.id}"`);
      // You still know what you picked up yourself.
      expect(knownOf(getPlayerView(s, 'b'), 'b')).toEqual(['5C', '3H']);
    });

    it('shown: everyone sees them', () => {
      expect(knownOf(getPlayerView(withPickup(true), 'a'), 'b')).toEqual(['5C', '3H']);
    });

    it('bots remember them either way', () => {
      const view = getPlayerView(withPickup(false), 'a', { botMemory: true });
      expect(knownOf(view, 'b')).toEqual(['5C', '3H']);
    });
  });
});
