// Public API of the Least Count engine. Pure and deterministic: no I/O, no clocks, no Math.random.

export const ENGINE_VERSION = '0.1.0';

export type * from './types';
export {
  DEFAULT_RULES,
  MAX_PLAYERS,
  MAX_REENTRIES,
  MIN_PLAYERS,
  RULE_OPTIONS,
  resolveRuleConfig,
  type RuleConfig,
} from './RuleConfig';
export { nextRandom, randomInt, seedRng, shuffle, type RngState } from './rng';
export {
  RANKS,
  SUITS,
  buildDeck,
  cardLabel,
  deckCountFor,
  isStandard,
  rankKey,
  rankLabel,
  suitColor,
} from './deck';
export {
  cardValue,
  handTotal,
  isWild,
  isWithinShowLimit,
  scoreShow,
  type ShowInput,
  type ShowScore,
} from './AutoScoreEngine';
export {
  applyAction,
  canPlayerReenter,
  canShow,
  createMatch,
  getHandTotal,
  getPickableCards,
  getPlayer,
  isMatchingDrop,
  reentryScore,
  type MatchSetup,
} from './LeastCountEngine';
export {
  getPlayerView,
  type PlayerView,
  type PlayerViewOptions,
  type PublicPlayer,
} from './PlayerView';
export { BOT_LEVELS, chooseBotAction, type BotDecision, type BotLevel } from './BotPlayer';
export { runBotMatch, type BotMatchOptions, type BotMatchResult } from './simulation';
