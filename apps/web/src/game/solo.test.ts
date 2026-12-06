import { describe, expect, it } from 'vitest';
import {
  chooseBotAction,
  DEFAULT_RULES,
  getPlayerView,
  seedRng,
  type RuleConfig,
} from '@least-count/engine';
import { formatLogEntry } from '@least-count/protocol';
import {
  applySoloAction,
  finishMatchInstantly,
  HUMAN_ID,
  isHumanOut,
  nextBotStep,
  settleBots,
  startNextRound,
  startSoloGame,
  type SoloGame,
  type SoloSetup,
} from './solo';

const setup = (config: Partial<RuleConfig> = {}): SoloSetup => ({
  name: 'Asha',
  bots: ['easy', 'medium', 'hard'],
  config: { ...DEFAULT_RULES, ...config },
});

/** Plays the human's seat with a Medium bot, the way a person would click through. */
function playMatch(game: SoloGame, now = 0): SoloGame {
  let rng = seedRng(99);
  let current = game;
  for (let i = 0; i < 20_000 && current.state.phase !== 'MATCH_END'; i++) {
    current = settleBots(current, now);
    const { phase } = current.state;
    if (phase === 'MATCH_END') break;
    const view = getPlayerView(current.state, HUMAN_ID);
    const decision = chooseBotAction(view, 'medium', rng);
    if (decision) {
      rng = decision.rng;
      const result = applySoloAction(current, decision.action, now);
      if (!result.ok) throw new Error(result.error.message);
      current = result.game;
    } else if (phase === 'ROUND_END') {
      current = startNextRound(current, now);
    } else if (isHumanOut(current)) {
      current = finishMatchInstantly(current, now);
    } else {
      throw new Error(`Stuck in ${phase}`);
    }
  }
  return current;
}

describe('startSoloGame', () => {
  it('seats the human first, then named bots, and the human plays first', () => {
    const game = startSoloGame(setup(), 1, 0);
    expect(game.state.players.map((p) => p.name)).toEqual(['Asha', 'Ravi', 'Lakshmi', 'Srinu']);
    expect(game.state.currentPlayerId).toBe(HUMAN_ID);
    expect(game.bots).toEqual({ bot1: 'easy', bot2: 'medium', bot3: 'hard' });
    expect(game.log[0]!.text).toMatch(/^Round 1 dealt\. Open Joker: /);
  });

  it('falls back to "You" for a blank name', () => {
    const game = startSoloGame({ ...setup(), name: '  ' }, 1, 0);
    expect(game.state.players[0]!.name).toBe('You');
  });
});

describe('turn flow', () => {
  it('waits for the human, then lets bots play until it is the human again', () => {
    let game = startSoloGame(setup(), 3, 0);
    expect(nextBotStep(game)).toBeNull();

    const hand = game.state.players[0]!.hand;
    const drop = applySoloAction(
      game,
      { type: 'DROP', playerId: HUMAN_ID, cardIds: [hand[0]!.id] },
      10,
    );
    if (!drop.ok) throw new Error(drop.error.message);
    game = drop.game;
    expect(game.turnStartedAt).toBe(0); // same turn: the timer keeps running

    const draw = applySoloAction(game, { type: 'DRAW', playerId: HUMAN_ID, source: 'closed' }, 20);
    if (!draw.ok) throw new Error(draw.error.message);
    game = draw.game;
    expect(game.turnStartedAt).toBe(20); // next player's turn
    expect(formatLogEntry(game.log.at(-1)!, HUMAN_ID, () => '')).toMatch(/^You drew /);

    expect(nextBotStep(game)?.playerId).toBe('bot1');
    game = settleBots(game, 30);
    expect(['bot1', 'bot2', 'bot3']).not.toContain(game.state.currentPlayerId);
  });

  it('reports rejected moves instead of throwing', () => {
    const game = startSoloGame(setup(), 3, 0);
    const result = applySoloAction(game, { type: 'DRAW', playerId: HUMAN_ID, source: 'closed' }, 0);
    expect(result.ok).toBe(false);
  });

  it('turns a timeout into a drop and a draw', () => {
    const game = startSoloGame(setup(), 4, 0);
    const result = applySoloAction(game, { type: 'TIMEOUT', playerId: HUMAN_ID }, 30_000);
    if (!result.ok) throw new Error(result.error.message);
    expect(formatLogEntry(result.game.log.at(-1)!, HUMAN_ID, () => '')).toBe('You ran out of time');
    expect(result.game.state.currentPlayerId).toBe('bot1');
  });
});

describe('whole matches', () => {
  it.each([1, 2, 3, 4, 5, 6])('seed %i plays from deal to a winner', (seed) => {
    const end = playMatch(startSoloGame(setup(), seed, 0));
    expect(end.state.phase).toBe('MATCH_END');
    expect(end.state.winnerId).not.toBeNull();
    expect(end.log.at(-1)!.tone).toBe('show');
    expect(end.log.length).toBeLessThanOrEqual(60);
  });

  it('works with re-entry on and every house rule changed', () => {
    const config: Partial<RuleConfig> = {
      reentry: true,
      showLimit: 'any',
      eliminationScore: 100,
      cardsPerPlayer: 5,
      faceCardValues: 'ranked',
      wrongShowPenalty: 'double',
      openJokerScope: 'sameColor',
      turnTimerSeconds: 0,
    };
    for (const seed of [11, 12, 13]) {
      const end = playMatch(startSoloGame(setup(config), seed, 0));
      expect(end.state.phase).toBe('MATCH_END');
    }
  });

  it('a human who is out can skip to the result', () => {
    let game = startSoloGame({ ...setup(), bots: ['hard', 'hard'] }, 21, 0);
    // Show at every chance with any hand, to get eliminated fast.
    for (let i = 0; i < 5_000 && !isHumanOut(game) && game.state.phase !== 'MATCH_END'; i++) {
      game = settleBots(game, 0);
      if (game.state.phase === 'ROUND_END') {
        game = startNextRound(game, 0);
        continue;
      }
      const view = getPlayerView(game.state, HUMAN_ID);
      if (view.currentPlayerId !== HUMAN_ID) continue;
      const highest = [...view.hand].sort(
        (a, b) => (b.kind === 'standard' ? b.rank : 0) - (a.kind === 'standard' ? a.rank : 0),
      )[0]!;
      const action = view.canShow
        ? ({ type: 'SHOW', playerId: HUMAN_ID } as const)
        : view.phase === 'AWAITING_DRAW'
          ? ({ type: 'DRAW', playerId: HUMAN_ID, source: 'closed' } as const)
          : ({ type: 'DROP', playerId: HUMAN_ID, cardIds: [highest.id] } as const);
      const result = applySoloAction(game, action, 0);
      if (!result.ok) throw new Error(result.error.message);
      game = result.game;
    }
    if (game.state.phase !== 'MATCH_END') {
      expect(isHumanOut(game)).toBe(true);
      game = finishMatchInstantly(game, 0);
    }
    expect(game.state.phase).toBe('MATCH_END');
  });
});
