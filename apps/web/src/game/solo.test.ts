import { describe, expect, it } from 'vitest';
import {
  chooseBotAction,
  DEFAULT_RULES,
  getPlayerView,
  isMatchingDrop,
  seedRng,
  type Action,
  type RuleConfig,
} from '@least-count/engine';
import { dealAnimationMs, formatLogEntry } from '@least-count/protocol';

/** The default setup deals 7 cards to each of 4 players. */
const DEAL_MS = dealAnimationMs(4 * 7);
import {
  applySoloAction,
  botDelay,
  finishMatchInstantly,
  HUMAN_ID,
  isHumanOut,
  nextBotStep,
  settleBots,
  soloHint,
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

    // A card that doesn't match the start card, so the turn goes on to a draw.
    const card = game.state.players[0]!.hand.find((c) => !isMatchingDrop(game.state, c))!;
    const drop = applySoloAction(
      game,
      { type: 'DROP', playerId: HUMAN_ID, cardIds: [card.id] },
      10,
    );
    if (!drop.ok) throw new Error(drop.error.message);
    game = drop.game;
    // Same turn: the timer keeps running (it starts once the deal animation has played).
    expect(game.turnStartedAt).toBe(DEAL_MS);

    const draw = applySoloAction(game, { type: 'DRAW', playerId: HUMAN_ID, source: 'closed' }, 20);
    if (!draw.ok) throw new Error(draw.error.message);
    game = draw.game;
    expect(game.turnStartedAt).toBe(20); // next player's turn
    expect(formatLogEntry(game.log.at(-1)!, HUMAN_ID, () => '')).toMatch(/^You drew /);

    expect(nextBotStep(game)?.playerId).toBe('bot1');
    game = settleBots(game, 30);
    expect(['bot1', 'bot2', 'bot3']).not.toContain(game.state.currentPlayerId);
  });

  it('starts the first turn of each round after the deal animation', () => {
    const game = startSoloGame(setup(), 3, 1_000);
    expect(game.turnStartedAt).toBe(1_000 + DEAL_MS);

    // Play to the end of the round, then deal again.
    let current = game;
    for (let i = 0; i < 5_000 && current.state.phase !== 'ROUND_END'; i++) {
      current = settleBots(current, 0);
      if (current.state.phase === 'ROUND_END') break;
      // The human just lets the clock run out; the bots end the round in time.
      const timeout = applySoloAction(current, { type: 'TIMEOUT', playerId: HUMAN_ID }, 0);
      if (!timeout.ok) throw new Error(timeout.error.message);
      current = timeout.game;
    }
    expect(current.state.phase).toBe('ROUND_END');
    const next = startNextRound(current, 50_000);
    expect(next.state.round.turnNumber).toBe(1);
    expect(next.turnStartedAt).toBe(50_000 + DEAL_MS);
  });

  it('makes a bot opening a round wait for the deal, then think as usual', () => {
    const game = startSoloGame({ ...setup(), bots: ['easy'] }, 5, 0);
    const opened = applySoloAction(game, { type: 'TIMEOUT', playerId: HUMAN_ID }, 0);
    if (!opened.ok) throw new Error(opened.error.message);
    // The bot's turn has begun normally, so it only thinks.
    const step = nextBotStep(opened.game)!;
    expect(botDelay(opened.game, step.action, 0)).toBe(1000);
    // A turn whose start still lies in the future waits that much longer.
    const early = { ...opened.game, turnStartedAt: 600 };
    expect(botDelay(early, step.action, 0)).toBe(1600);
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

describe('soloHint', () => {
  const apply = (game: SoloGame, action: Action) => {
    const result = applySoloAction(game, action, 0);
    if (!result.ok) throw new Error(result.error.message);
    return result.game;
  };

  it("only answers on the human's move, counts each hint and leaves the bots' RNG alone", () => {
    const start = startSoloGame(setup(), 7, 0);
    const first = soloHint(start)!;
    expect(first.game.hintsUsed).toBe(1);
    expect(first.game.botRng).toEqual(start.botRng);

    // The hint is a move the engine accepts. A drop that isn't a match leaves the draw: the
    // hint covers that too.
    let game = apply(first.game, first.action);
    if (game.state.phase === 'AWAITING_DRAW') {
      const draw = soloHint(game)!;
      expect(draw.action.type).toBe('DRAW');
      expect(draw.game.hintsUsed).toBe(2);
      game = apply(draw.game, draw.action);
    }
    expect(game.state.currentPlayerId).not.toBe(HUMAN_ID);
    expect(soloHint(game)).toBeNull();
  });
});
