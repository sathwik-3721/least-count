import { describe, expect, it } from 'vitest';
import {
  buildDeck,
  DEFAULT_RULES,
  getPlayerView,
  type Card,
  type PlayerView,
} from '@least-count/engine';
import { HUMAN_ID, startSoloGame } from './solo';
import {
  badShowText,
  dealOrder,
  drawnCardId,
  dropLabel,
  sameRankIds,
  scoreHistory,
  showNeedsHold,
  soloAvatars,
  tipFor,
  turnStatus,
} from './view';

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

describe('drawnCardId', () => {
  const hand = [card('S9'), card('H4')];
  it('finds the drawn card, wherever it lands in the hand', () => {
    expect(drawnCardId(hand, [card('S9'), card('D2'), card('H4')])).toBe('0-D2');
    // A timeout drops and draws in one step.
    expect(drawnCardId(hand, [card('D2'), card('H4')])).toBe('0-D2');
  });
  it('is null after a drop, or when nothing changed', () => {
    expect(drawnCardId(hand, [card('H4')])).toBeNull();
    expect(drawnCardId(hand, hand)).toBeNull();
  });
});

describe('badShowText', () => {
  const base = viewWith({});
  const view: PlayerView = {
    ...base,
    players: ['Asha', 'Ravi', 'Meera'].map((name, i) => ({
      ...base.players[0]!,
      id: i === 0 ? HUMAN_ID : name,
      name,
    })),
  };
  /** Hand totals for you, Ravi and Meera. */
  const text = (callerId: string, ...totals: number[]) =>
    badShowText(view, {
      roundNumber: 1,
      callerId,
      outcome: 'bad',
      openJoker: view.openJoker,
      players: view.players.map((p, i) => ({
        playerId: p.id,
        hand: [],
        handTotal: totals[i]!,
        points: p.id === callerId ? 25 : totals[i]!,
        scoreAfter: 30,
        eliminated: false,
      })),
    });

  it('names whoever had the lowest hand', () => {
    expect(text(HUMAN_ID, 4, 3, 9)).toBe('Ravi had 3, you had 4: penalty +25.');
    expect(text(HUMAN_ID, 4, 3, 3)).toBe('Ravi and Meera had 3, you had 4: penalty +25.');
    expect(text('Ravi', 2, 4, 2)).toBe('You and Meera had 2, Ravi had 4: penalty +25.');
  });

  it('says so when it was a tie', () => {
    expect(text(HUMAN_ID, 4, 4, 9)).toBe('Ravi also had 4: penalty +25.');
    expect(text('Ravi', 4, 4, 9)).toBe('You also had 4: penalty +25.');
  });
});

describe('tipFor', () => {
  const yours = { currentPlayerId: HUMAN_ID, phase: 'AWAITING_ACTION', canShow: false } as const;

  it('fits the moment of your turn', () => {
    expect(tipFor(viewWith(yours), [])?.id).toBe('drop');
    expect(tipFor(viewWith({ ...yours, phase: 'AWAITING_DRAW' }), [])?.id).toBe('draw');
    expect(tipFor(viewWith({ ...yours, canShow: true }), [])?.id).toBe('show');
  });

  it('stays quiet once seen, on other turns and between rounds', () => {
    expect(tipFor(viewWith(yours), ['drop'])).toBeNull();
    expect(tipFor(viewWith({ ...yours, currentPlayerId: 'bot-1' }), [])).toBeNull();
    expect(tipFor(viewWith({ ...yours, phase: 'ROUND_END' }), [])).toBeNull();
  });

  it('follows the Tied Show rule', () => {
    const show = { ...yours, canShow: true };
    const config = { ...DEFAULT_RULES, tiedShowContinues: true };
    expect(tipFor(viewWith(show), [])?.text).toContain('as low or lower');
    expect(tipFor(viewWith({ ...show, config }), [])?.text).not.toContain('as low');
    expect(tipFor(viewWith({ ...show, config, hand: [] }), [])?.text).toContain('as low or lower');
  });
});

describe('turnStatus', () => {
  const yours = { currentPlayerId: HUMAN_ID, phase: 'AWAITING_ACTION', canShow: false } as const;
  const start = { playerId: null, cards: [card('S5')] };
  const mine = { playerId: HUMAN_ID, cards: [card('S9')] };

  it.each<[string, Partial<PlayerView>, string]>([
    ['your move', yours, 'Your turn: tap or drag cards to drop'],
    ['Show is open', { ...yours, canShow: true }, 'Your turn: drop, or call Show'],
    ['after a tied Show', { ...yours, showTied: true }, 'It was a tie: drop a card to play on'],
    ['an empty hand', { ...yours, canShow: true, hand: [] }, 'Your hand is empty: call Show'],
    [
      'drawing over the start card',
      { ...yours, phase: 'AWAITING_DRAW', openPile: [start, mine] },
      'Draw from the closed pile',
    ],
    ["someone else's turn", { ...yours, currentPlayerId: 'bot1' }, 'Ravi is playing…'],
  ])('says what to do: %s', (_name, patch, text) => {
    expect(turnStatus(viewWith(patch))).toBe(text);
  });

  it('names whose cards you can take, and says when you are out', () => {
    const openPile = [{ playerId: 'bot1', cards: [card('S5')] }, mine];
    expect(turnStatus(viewWith({ ...yours, phase: 'AWAITING_DRAW', openPile }))).toContain(
      "one of Ravi's cards",
    );
    const base = viewWith({});
    const players = base.players.map((p) =>
      p.id === HUMAN_ID ? { ...p, status: 'eliminated' as const } : p,
    );
    expect(turnStatus({ ...base, players, canReenter: false })).toContain("You're out");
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

describe('scoreHistory', () => {
  // Three seats: you, Ravi and Lakshmi. Round 1: you Show, Ravi and Lakshmi go out, Ravi comes
  // back. Round 2: Ravi's Bad Show; Lakshmi sits it out.
  const base = getPlayerView(
    startSoloGame({ name: 'Asha', bots: ['easy', 'easy'], config: DEFAULT_RULES }, 1, 0).state,
    HUMAN_ID,
  );
  const [you, ravi, lakshmi] = base.players.map((p) => p.id) as [string, string, string];
  const view: PlayerView = {
    ...base,
    players: base.players.map((p) =>
      p.id === you
        ? { ...p, score: 0 }
        : p.id === ravi
          ? { ...p, score: 110 }
          : { ...p, score: 205, status: 'eliminated' },
    ),
    roundHistory: [
      {
        roundNumber: 1,
        callerId: you,
        outcome: 'good',
        players: [
          { playerId: you, points: 0, scoreAfter: 0, eliminated: false },
          { playerId: ravi, points: 201, scoreAfter: 201, eliminated: true },
          { playerId: lakshmi, points: 205, scoreAfter: 205, eliminated: true },
        ],
        reentries: [{ playerId: ravi, score: 70 }],
      },
      {
        roundNumber: 2,
        callerId: ravi,
        outcome: 'bad',
        players: [
          { playerId: you, points: 0, scoreAfter: 0, eliminated: false },
          { playerId: ravi, points: 40, scoreAfter: 110, eliminated: false },
        ],
        reentries: [],
      },
    ],
  };

  it('gives one cell per round in order, and totals equal to the standings', () => {
    const { rounds, rows } = scoreHistory(view);
    expect(rounds).toEqual([1, 2]);
    expect(rows.map((r) => r.id)).toEqual([you, ravi, lakshmi]);
    expect(rows.map((r) => r.total)).toEqual(view.players.map((p) => p.score));
    expect(rows[0]!.you).toBe(true);
  });

  it('marks only what was recorded, and leaves a sat-out round empty', () => {
    const [mine, his, hers] = scoreHistory(view).rows;
    expect(mine!.cells.map((c) => c?.marks)).toEqual([['Show'], []]);
    expect(his!.cells.map((c) => c?.marks)).toEqual([['Out', 'Back at 70'], ['Bad Show']]);
    expect(hers!.cells[0]).toMatchObject({ points: 205, marks: ['Out'] });
    expect(hers!.cells[1]).toBeNull();
    expect(hers!.out).toBe(true);
  });

  it('is empty before the first Show', () => {
    expect(scoreHistory(base).rounds).toEqual([]);
  });
});

describe('soloAvatars', () => {
  it('gives you your avatar and each bot a different free one, the same every time', () => {
    const players = [{ id: 'bot1' }, { id: HUMAN_ID }, { id: 'bot2' }];
    expect(soloAvatars(players, HUMAN_ID, 1)).toEqual({ bot1: 0, [HUMAN_ID]: 1, bot2: 2 });
  });
});
