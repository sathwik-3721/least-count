/** Host settings. Every field has a fixed set of allowed values, listed in `RULE_OPTIONS`. */
export interface RuleConfig {
  /** A player may call Show only when their hand total is at most this. `'any'` = Open Show. */
  readonly showLimit: 3 | 5 | 7 | 10 | 'any';
  /** Reaching this cumulative score eliminates a player. */
  readonly eliminationScore: 100 | 200 | 300;
  readonly cardsPerPlayer: 5 | 6 | 7;
  /** `'flat'`: J, Q, K are 10 each. `'ranked'`: J = 11, Q = 12, K = 13. */
  readonly faceCardValues: 'flat' | 'ranked';
  /** Points added to a Bad Show caller. `'double'` = twice the caller's hand total. */
  readonly wrongShowPenalty: 25 | 40 | 'double';
  /**
   * A Show that ties the lowest other hand is turned down and the round goes on, instead of being
   * a Bad Show. An empty-handed caller can't play on, so for them a tie is still a Bad Show.
   */
  readonly tiedShowContinues: boolean;
  /** `'allSuits'`: every card of the Open Joker's rank is wild. `'sameColor'`: only those of its color. */
  readonly openJokerScope: 'allSuits' | 'sameColor';
  /** Lets an eliminated player re-enter at the highest active score (once per match). */
  readonly reentry: boolean;
  /** 0 = no timer. The engine doesn't keep time; the host sends a TIMEOUT action. */
  readonly turnTimerSeconds: 0 | 15 | 30 | 45;
  /**
   * Show the cards each player took from the open pile face-up on their seat. Off (the default)
   * plays like a real table: everyone saw the pickup, but has to remember it. Bots remember
   * either way (see `getPlayerView`'s `botMemory`).
   */
  readonly showPickups: boolean;
}

export const RULE_OPTIONS = {
  showLimit: [3, 5, 7, 10, 'any'],
  eliminationScore: [100, 200, 300],
  cardsPerPlayer: [5, 6, 7],
  faceCardValues: ['flat', 'ranked'],
  wrongShowPenalty: [25, 40, 'double'],
  tiedShowContinues: [false, true],
  openJokerScope: ['allSuits', 'sameColor'],
  reentry: [false, true],
  turnTimerSeconds: [0, 15, 30, 45],
  showPickups: [false, true],
} as const satisfies { readonly [K in keyof RuleConfig]: readonly RuleConfig[K][] };

export const DEFAULT_RULES: RuleConfig = {
  showLimit: 5,
  eliminationScore: 200,
  cardsPerPlayer: 7,
  faceCardValues: 'flat',
  wrongShowPenalty: 25,
  tiedShowContinues: false,
  openJokerScope: 'allSuits',
  reentry: false,
  turnTimerSeconds: 30,
  showPickups: false,
};

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
/** How many times one player may re-enter in a match. */
export const MAX_REENTRIES = 1;

/**
 * Fills in defaults and checks every value against `RULE_OPTIONS`.
 * @throws RangeError if a value isn't allowed (e.g. config sent by a client).
 */
export function resolveRuleConfig(overrides: Partial<RuleConfig> = {}): RuleConfig {
  const config = { ...DEFAULT_RULES, ...overrides };
  for (const key of Object.keys(RULE_OPTIONS) as (keyof RuleConfig)[]) {
    const allowed: readonly unknown[] = RULE_OPTIONS[key];
    if (!allowed.includes(config[key])) {
      throw new RangeError(
        `Invalid rule ${key}=${String(config[key])}; allowed: ${allowed.join(', ')}`,
      );
    }
  }
  for (const key of Object.keys(overrides)) {
    if (!Object.hasOwn(RULE_OPTIONS, key)) throw new RangeError(`Unknown rule ${key}`);
  }
  return config;
}
