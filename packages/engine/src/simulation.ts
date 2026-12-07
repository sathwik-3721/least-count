import { chooseBotAction, type BotLevel } from './BotPlayer';
import { applyAction, createMatch, type MatchSetup } from './LeastCountEngine';
import { getPlayerView } from './PlayerView';
import { seedRng } from './rng';
import type { Action, GameState, PlayerId } from './types';

export interface BotMatchOptions {
  /** Seat order with each bot's level. */
  readonly bots: readonly { readonly id: PlayerId; readonly level: BotLevel }[];
  readonly config?: MatchSetup['config'];
  readonly seed: number;
  /** Safety cap so a stuck match can't loop forever. */
  readonly maxActions?: number;
  /** Called after every applied action (for invariant checks in tests). */
  readonly onAction?: (state: GameState, action: Action) => void;
}

export interface BotMatchResult {
  readonly finished: boolean;
  readonly winnerId: PlayerId | null;
  readonly rounds: number;
  readonly actions: number;
  readonly state: GameState;
}

/**
 * Plays a whole match between bots, each deciding from its own PlayerView, the same way the
 * server will. Deterministic for a seed. Used for tests and for tuning bot difficulty.
 */
export function runBotMatch({
  bots,
  config,
  seed,
  maxActions = 20_000,
  onAction,
}: BotMatchOptions): BotMatchResult {
  const levels = new Map(bots.map((b) => [b.id, b.level]));
  let state = createMatch({
    players: bots.map((b) => ({ id: b.id, name: b.id })),
    seed,
    ...(config ? { config } : {}),
  });
  // Bots get their own RNG stream, separate from the deck's, so their choices don't change deals.
  let botRng = seedRng(seed ^ 0x5bd1e995);
  let actions = 0;

  while (state.phase !== 'MATCH_END' && actions < maxActions) {
    let action: Action | null = null;

    if (state.phase === 'ROUND_END') {
      for (const bot of bots) {
        const decision = chooseBotAction(
          getPlayerView(state, bot.id, { botMemory: true }),
          bot.level,
          botRng,
        );
        if (decision) {
          action = decision.action;
          botRng = decision.rng;
          break;
        }
      }
      action ??= { type: 'NEXT_ROUND' };
    } else {
      const current = state.currentPlayerId!;
      const decision = chooseBotAction(
        getPlayerView(state, current, { botMemory: true }),
        levels.get(current)!,
        botRng,
      );
      if (!decision) throw new Error(`Bot ${current} made no move in ${state.phase}`);
      action = decision.action;
      botRng = decision.rng;
    }

    const result = applyAction(state, action);
    if (!result.ok) {
      throw new Error(`seed ${seed}: bot move ${action.type} rejected: ${result.error.message}`);
    }
    state = result.state;
    actions++;
    onAction?.(state, action);
  }

  return {
    finished: state.phase === 'MATCH_END',
    winnerId: state.winnerId,
    rounds: state.round.number,
    actions,
    state,
  };
}
