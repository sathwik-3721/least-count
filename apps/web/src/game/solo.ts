/**
 * Solo mode: one human against bots, run entirely in the browser.
 *
 * This file is pure (no React, no timers, no Date.now) so the whole flow can be tested by
 * playing matches in a loop. `useSoloGame` adds the timing on top: bot "thinking" delays, the
 * turn timer and the next-round countdown.
 */
import {
  applyAction,
  chooseBotAction,
  createMatch,
  getPlayer,
  getPlayerView,
  seedRng,
  type Action,
  type BotLevel,
  type EngineError,
  type GameState,
  type PlayerId,
  type RngState,
  type RuleConfig,
} from '@least-count/engine';
import {
  appendLog,
  BOT_NAMES,
  cardsDealt,
  dealAnimationMs,
  describeAction,
  roundDealtEntry,
  turnKey,
  type LogEntry,
} from '@least-count/protocol';

export const HUMAN_ID = 'you';

export interface SoloSetup {
  readonly name: string;
  /** One entry per bot seat, 1–7 bots. */
  readonly bots: readonly BotLevel[];
  readonly config: RuleConfig;
}

export interface SoloGame {
  readonly setup: SoloSetup;
  readonly state: GameState;
  readonly bots: Readonly<Record<PlayerId, BotLevel>>;
  readonly botRng: RngState;
  /** Newest last, capped at LOG_LIMIT. */
  readonly log: readonly LogEntry[];
  /**
   * When the current turn (or the round-end pause) began, in ms. Drives the turn timer and the
   * next-round countdown. Dropping doesn't restart it: the timer covers the whole turn.
   * After a deal it lies `dealAnimationMs()` in the future, so the first turn waits for the
   * deal animation.
   */
  readonly turnStartedAt: number;
  /** Hints asked for this match, shown at match end. */
  readonly hintsUsed: number;
}

export function startSoloGame(setup: SoloSetup, seed: number, now: number): SoloGame {
  const bots: Record<PlayerId, BotLevel> = {};
  const players = [{ id: HUMAN_ID, name: setup.name.trim() || 'You' }];
  setup.bots.forEach((level, i) => {
    const id = `bot${i + 1}`;
    bots[id] = level;
    players.push({ id, name: BOT_NAMES[i] ?? `Bot ${i + 1}` });
  });
  // The dealer defaults to the last seat, so the human plays first.
  const state = createMatch({ players, config: setup.config, seed });
  return {
    setup,
    state,
    bots,
    botRng: seedRng(seed ^ 0x2545f491),
    log: appendLog([], [roundDealtEntry(state)]),
    turnStartedAt: now + dealAnimationMs(cardsDealt(state)),
    hintsUsed: 0,
  };
}

export type SoloResult = { ok: true; game: SoloGame } | { ok: false; error: EngineError };

/** Applies one action (from the human, a bot, or the timer) and logs what happened. */
export function applySoloAction(game: SoloGame, action: Action, now: number): SoloResult {
  const result = applyAction(game.state, action);
  if (!result.ok) return result;
  const before = game.state;
  const after = result.state;
  return {
    ok: true,
    game: {
      ...game,
      state: after,
      log: appendLog(game.log, describeAction(before, action, after)),
      turnStartedAt:
        turnKey(before) === turnKey(after)
          ? game.turnStartedAt
          : action.type === 'NEXT_ROUND'
            ? now + dealAnimationMs(cardsDealt(after))
            : now,
    },
  };
}

/**
 * What the Medium bot would do in the human's place, or null when it isn't their move. It reads
 * the human's own view (no bot memory), so a hint never sees a hidden card. Its RNG is separate,
 * so asking for a hint never changes how the bots play.
 */
export function soloHint(game: SoloGame): { game: SoloGame; action: Action } | null {
  const { state } = game;
  if (state.currentPlayerId !== HUMAN_ID) return null;
  if (state.phase !== 'AWAITING_ACTION' && state.phase !== 'AWAITING_DRAW') return null;
  const view = getPlayerView(state, HUMAN_ID);
  const decision = chooseBotAction(view, 'medium', seedRng(game.hintsUsed + 1));
  if (!decision) return null;
  return { game: { ...game, hintsUsed: game.hintsUsed + 1 }, action: decision.action };
}

export interface BotStep {
  readonly playerId: PlayerId;
  readonly action: Action;
  /** The game with the bot's RNG advanced (the action is not applied yet). */
  readonly game: SoloGame;
}

/**
 * The next thing a bot wants to do, or null if it's the human's move (or nobody's).
 * At ROUND_END this is a bot re-entering; NEXT_ROUND itself is left to the human or the countdown.
 */
export function nextBotStep(game: SoloGame): BotStep | null {
  const { state } = game;
  const candidates =
    state.phase === 'ROUND_END'
      ? Object.keys(game.bots)
      : state.currentPlayerId && game.bots[state.currentPlayerId]
        ? [state.currentPlayerId]
        : [];
  for (const playerId of candidates) {
    const decision = chooseBotAction(
      getPlayerView(state, playerId, { botMemory: true }),
      game.bots[playerId]!,
      game.botRng,
    );
    if (decision) {
      return { playerId, action: decision.action, game: { ...game, botRng: decision.rng } };
    }
  }
  return null;
}

/** Applies every pending bot step, then NEXT_ROUND. Used by the "Next round" button. */
export function startNextRound(game: SoloGame, now: number): SoloGame {
  let current = settleBots(game, now);
  if (current.state.phase !== 'ROUND_END') return current;
  const result = applySoloAction(current, { type: 'NEXT_ROUND' }, now);
  if (result.ok) current = result.game;
  return current;
}

/** Plays bot steps until it's the human's move, the round ends, or the match ends. */
export function settleBots(game: SoloGame, now: number, limit = 10_000): SoloGame {
  let current = game;
  for (let i = 0; i < limit; i++) {
    const step = nextBotStep(current);
    if (!step) break;
    const result = applySoloAction(step.game, step.action, now);
    if (!result.ok)
      throw new Error(`Bot ${step.playerId} made an illegal move: ${result.error.message}`);
    current = result.game;
  }
  return current;
}

/**
 * For a human who is out: plays the rest of the match instantly.
 * Rounds advance automatically; the human never gets a re-entry choice here.
 */
export function finishMatchInstantly(game: SoloGame, now: number): SoloGame {
  let current = game;
  for (let i = 0; i < 2_000 && current.state.phase !== 'MATCH_END'; i++) {
    current = settleBots(current, now);
    if (current.state.phase === 'ROUND_END') current = startNextRound(current, now);
    else if (current.state.phase !== 'MATCH_END' && !nextBotStep(current)) break;
  }
  return current;
}

/**
 * How long a bot waits before this action, in ms: its "thinking" time, plus whatever is left of
 * the deal animation when it opens a round.
 */
export function botDelay(game: SoloGame, action: Action, now: number): number {
  const humanOut = getPlayer(game.state, HUMAN_ID).status === 'eliminated';
  const base = action.type === 'DRAW' ? 650 : action.type === 'REENTER' ? 500 : 1000;
  const thinking = humanOut ? Math.round(base * 0.4) : base;
  const grace = game.state.phase === 'ROUND_END' ? 0 : Math.max(0, game.turnStartedAt - now);
  return thinking + grace;
}

export function isHumanOut(game: SoloGame): boolean {
  const view = getPlayerView(game.state, HUMAN_ID);
  return view.players.find((p) => p.id === HUMAN_ID)!.status === 'eliminated' && !view.canReenter;
}
