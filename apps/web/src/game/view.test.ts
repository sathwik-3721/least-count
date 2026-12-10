import { describe, expect, it } from 'vitest';
import {
  buildDeck,
  DEFAULT_RULES,
  getPlayerView,
  type Card,
  type PlayerView,
} from '@least-count/engine';
import { HUMAN_ID, startSoloGame } from './solo';
import { dealOrder, dropLabel, sameRankIds, showNeedsHold } from './view';

const deck = buildDeck(1);
const card = (id: string): Card => deck.find((c) => c.id === `0-${id}`)!;

/** A real opening view, with the open pile and config swapped for the case under test. */
function viewWith(patch: Partial<PlayerView>): PlayerView {
  const game = startSoloGame({ name: 'Asha', bots: ['easy'], config: DEFAULT_RULES }, 1, 0);
  return { ...getPlayerView(game.state, HUMAN_ID), ...patch };
}

describe('dropLabel', () => {
  it('asks for a selection when nothing is picked', () => {
    expect(dropLabel(viewWith({}), [])).toEqual({ text: 'Select cards to drop', matching: false });
  });

  it('names one card, or counts a set of one rank', () => {
    const view = viewWith({ openPile: [{ playerId: null, cards: [card('S5')] }] });
    expect(dropLabel(view, [card('H13')]).text).toBe('Drop K♥');
    expect(dropLabel(view, [card('S9'), card('H9'), card('D9')]).text).toBe('Drop 3 × 9');
  });

  it('says Match, with no draw, when the rank matches the last drop', () => {
    const view = viewWith({
      phase: 'AWAITING_ACTION',
      openPile: [
        { playerId: null, cards: [card('S5')] },
        { playerId: 'bot-1', cards: [card('C9')] },
      ],
    });
    expect(dropLabel(view, [card('S9')])).toEqual({ text: 'Match 9♠ · no draw', matching: true });
  });

  it('says Match against the dealer’s start card on the first turn', () => {
    const view = viewWith({
      phase: 'AWAITING_ACTION',
      openPile: [{ playerId: null, cards: [card('C9')] }],
    });
    expect(dropLabel(view, [card('S9')])).toEqual({ text: 'Match 9♠ · no draw', matching: true });
  });
});

describe('sameRankIds', () => {
  it('lists the other cards of the picked rank', () => {
    const hand = [card('S9'), card('H9'), card('D4')];
    expect([...sameRankIds(hand, [card('S9')])]).toEqual(['0-H9']);
    expect(sameRankIds(hand, []).size).toBe(0);
  });
});

describe('showNeedsHold', () => {
  it('only guards Show with no limit and a hand over 10', () => {
    const base = viewWith({});
    const withLimit = (showLimit: PlayerView['config']['showLimit'], handTotal: number) =>
      showNeedsHold({ ...base, handTotal, config: { ...base.config, showLimit } });
    expect(withLimit('any', 11)).toBe(true);
    expect(withLimit('any', 10)).toBe(false);
    expect(withLimit(10, 30)).toBe(false);
  });
});

describe('dealOrder', () => {
  it("deals one card at a time from the dealer's left, skipping players who are out", () => {
    const base = viewWith({});
    const players = ['you', 'bot1', 'bot2', 'bot3'].map((id, i) => ({
      ...base.players[0]!,
      id,
      status: i === 2 ? ('eliminated' as const) : ('active' as const),
    }));
    const view = {
      ...base,
      players,
      dealerId: 'bot3',
      config: { ...base.config, cardsPerPlayer: 5 as const },
    };
    expect(dealOrder(view)).toEqual([
      ...['you', 'bot1', 'bot3'],
      ...['you', 'bot1', 'bot3'],
      ...['you', 'bot1', 'bot3'],
      ...['you', 'bot1', 'bot3'],
      ...['you', 'bot1', 'bot3'],
    ]);
  });
});
