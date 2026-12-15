import { describe, expect, it } from 'vitest';
import { chooseBotAction, type BotLevel } from './BotPlayer';
import { applyAction } from './LeastCountEngine';
import { getPlayerView } from './PlayerView';
import { seedRng } from './rng';
import { handOf, labelsOf, scenario, type Scenario } from './testing';
import type { Action, GameState } from './types';

function decide(state: GameState, level: BotLevel, playerId = state.currentPlayerId!) {
  return (
    chooseBotAction(getPlayerView(state, playerId, { botMemory: true }), level, seedRng(1))
      ?.action ?? null
  );
}

/** Labels of the cards a DROP action would put down. */
function droppedLabels(state: GameState, action: Action | null): string[] {
  if (action?.type !== 'DROP') throw new Error(`Expected DROP, got ${action?.type}`);
  const hand = handOf(state, action.playerId);
  return labelsOf(action.cardIds.map((id) => hand.find((c) => c.id === id)!));
}

/** A state where player `a` has just dropped KS and must draw. */
function awaitingDraw(hand: string[], pickable: string[], extra: Partial<Scenario> = {}) {
  return scenario({
    hands: { a: hand, b: ['5C', '6C', '7C'] },
    openPile: [
      [null, ['9C']],
      ['b', pickable],
      ['a', ['KS']],
    ],
    phase: 'AWAITING_DRAW',
    ...extra,
  });
}

const ALL: BotLevel[] = ['easy', 'medium', 'hard'];

describe('chooseBotAction: general', () => {
  it.each(ALL)('%s does nothing when it is not its turn', (level) => {
    const s = scenario({ hands: { a: ['9S'], b: ['9H'] } });
    expect(decide(s, level, 'b')).toBeNull();
  });

  it.each(ALL)('%s calls Show with an empty hand', (level) => {
    const s = scenario({ hands: { a: [], b: ['9H'] } });
    expect(decide(s, level)).toEqual({ type: 'SHOW', playerId: 'a' });
  });

  it.each(ALL)('%s drops after a tied Show instead of calling it again', (level) => {
    const shown = applyAction(
      scenario({ hands: { a: ['AS'], b: ['AH'] }, config: { tiedShowContinues: true } }),
      { type: 'SHOW', playerId: 'a' },
    );
    if (!shown.ok) throw new Error(shown.error.message);
    expect(decide(shown.state, level)?.type).toBe('DROP');
  });

  it.each(ALL)('%s re-enters when it is allowed to', (level) => {
    const shown = applyAction(
      scenario({
        hands: { a: ['AS'], b: ['KD', 'KH'], c: ['5H'] },
        scores: { b: 190 },
        config: { reentry: true },
      }),
      { type: 'SHOW', playerId: 'a' },
    );
    if (!shown.ok) throw new Error(shown.error.message);
    expect(decide(shown.state, level, 'b')).toEqual({ type: 'REENTER', playerId: 'b' });
    expect(decide(shown.state, level, 'a')).toBeNull();
  });

  it.each(ALL)(
    '%s decides only from what it can see (hidden cards make no difference)',
    (level) => {
      const base: Scenario = { hands: { a: ['3S', 'AH', '9D', '9C'], b: [] }, turnNumber: 4 };
      const one = scenario({ ...base, hands: { ...base.hands, b: ['AC', 'AD', '2S'] } });
      const two = scenario({ ...base, hands: { ...base.hands, b: ['KC', 'KD', 'QH'] } });
      const a1 = decide(one, level);
      const a2 = decide(two, level);
      expect(a1?.type).toBe(a2?.type);
      if (a1?.type === 'DROP') expect(droppedLabels(one, a1)).toEqual(droppedLabels(two, a2));
    },
  );

  it.each(ALL)('%s always produces a legal move', (level) => {
    const states = [
      scenario({ hands: { a: ['KS', 'KH', '3C', 'JK'], b: ['5C'] } }),
      awaitingDraw(['8S', '7H'], ['QD', 'QC']),
      scenario({
        hands: { a: ['2S', '2H'], b: ['5C'] },
        openPile: [
          [null, ['9C']],
          ['b', ['2D']],
        ],
      }),
    ];
    for (const s of states) {
      const action = decide(s, level)!;
      expect(applyAction(s, action).ok).toBe(true);
    }
  });
});

describe('Easy', () => {
  it('calls Show as soon as it may', () => {
    const s = scenario({ hands: { a: ['2S', '3H'], b: ['AC'] } });
    expect(decide(s, 'easy')).toEqual({ type: 'SHOW', playerId: 'a' });
  });

  it('drops every card of its highest-value rank', () => {
    const s = scenario({ hands: { a: ['KS', 'KH', '3C', '9D'], b: ['5C'] } });
    expect(droppedLabels(s, decide(s, 'easy'))).toEqual(['KS', 'KH']);
  });

  it('always draws from the closed pile', () => {
    expect(decide(awaitingDraw(['8S', '7H'], ['AH']), 'easy')).toMatchObject({ source: 'closed' });
  });
});

describe('Medium and Hard: dropping', () => {
  it.each(['medium', 'hard'] as const)(
    '%s takes a matching drop that beats a high single',
    (level) => {
      const s = scenario({
        hands: { a: ['7S', '7D', 'KH'], b: ['5C'] },
        openPile: [
          [null, ['9C']],
          ['b', ['7C']],
        ],
      });
      expect(droppedLabels(s, decide(s, level))).toEqual(['7S', '7D']);
    },
  );

  it.each(['medium', 'hard'] as const)(
    '%s matches the dealer’s start card on the first turn',
    (level) => {
      const s = scenario({
        hands: { a: ['7S', '7D', 'KH'], b: ['5C'] },
        openPile: [[null, ['7C']]],
        turnNumber: 1,
      });
      const action = decide(s, level);
      expect(droppedLabels(s, action)).toEqual(['7S', '7D']);
      const after = applyAction(s, action!);
      if (!after.ok) throw new Error(after.error.message);
      expect(after.state.phase).toBe('AWAITING_ACTION');
      expect(after.state.currentPlayerId).toBe('b');
    },
  );

  it.each(['medium', 'hard'] as const)('%s prefers a high pair over a higher single', (level) => {
    const s = scenario({
      hands: { a: ['8S', '8D', 'KH', '2C'], b: ['5C'] },
      openPile: [[null, ['3C']]],
    });
    expect(droppedLabels(s, decide(s, level))).toEqual(['8S', '8D']);
  });

  it.each(['medium', 'hard'] as const)('%s keeps jokers and Open Joker cards', (level) => {
    // The Open Joker is QS, so QH is worth 0, like the printed joker.
    const s = scenario({
      hands: { a: ['JK', 'QH', '6C', '2D'], b: ['5C'] },
      openPile: [[null, ['KC']]],
    });
    expect(droppedLabels(s, decide(s, level))).toEqual(['6C']);
  });
});

describe('Medium and Hard: drawing', () => {
  it.each(['medium', 'hard'] as const)('%s takes a wild open card', (level) => {
    const s = awaitingDraw(['8S', '7H'], ['QD']);
    expect(decide(s, level)).toMatchObject({ source: 'open' });
  });

  it.each(['medium', 'hard'] as const)('%s takes a card that pairs with its hand', (level) => {
    expect(decide(awaitingDraw(['8S', '9H'], ['8D']), level)).toMatchObject({ source: 'open' });
  });

  it.each(['medium', 'hard'] as const)('%s leaves a high unpaired card', (level) => {
    expect(decide(awaitingDraw(['8S', '9H'], ['KC']), level)).toMatchObject({ source: 'closed' });
  });

  it.each(['medium', 'hard'] as const)(
    '%s near the Show limit: takes a card that keeps it under, else gambles on the closed pile',
    (level) => {
      expect(decide(awaitingDraw(['2S', 'AH'], ['2C']), level)).toMatchObject({ source: 'open' });
      expect(decide(awaitingDraw(['2S', 'AH'], ['4C']), level)).toMatchObject({ source: 'closed' });
    },
  );
});

describe('calling Show', () => {
  it('Medium waits while an opponent is down to a card or two', () => {
    const s = scenario({ hands: { a: ['4S'], b: ['9C'] } });
    expect(decide(s, 'medium')?.type).toBe('DROP');
  });

  it('Medium shows with a very low hand, or when every opponent holds 3+ cards', () => {
    expect(decide(scenario({ hands: { a: ['2S'], b: ['9C'] } }), 'medium')?.type).toBe('SHOW');
    expect(decide(scenario({ hands: { a: ['4S'], b: ['9C', '8C', '7C'] } }), 'medium')?.type).toBe(
      'SHOW',
    );
  });

  it('Hard does not show into a known lower card', () => {
    const s = scenario({ hands: { a: ['3S', 'AH'], b: ['AC'] }, known: { b: ['AC'] } });
    expect(decide(s, 'hard')?.type).toBe('DROP');
  });

  it('Hard shows when opponents hold many unknown cards', () => {
    const s = scenario({
      hands: { a: ['3S', 'AH'], b: ['9C', '8C', '7C', '6C', '5C', '4C', '3C'] },
    });
    expect(decide(s, 'hard')?.type).toBe('SHOW');
  });

  it.each(['medium', 'hard'] as const)(
    '%s shows whenever allowed once a round drags on',
    (level) => {
      const s = scenario({
        hands: { a: ['3S', 'AH'], b: ['AC'] },
        known: { b: ['AC'] },
        turnNumber: 61, // 30+ turns each for 2 players
      });
      expect(decide(s, level)?.type).toBe('SHOW');
    },
  );
});
