import { cardValue } from './AutoScoreEngine';
import { buildDeck, deckCountFor, rankKey } from './deck';
import type { PlayerView } from './PlayerView';
import { randomInt, type RngState } from './rng';
import type { Action, Card, RankKey } from './types';

export type BotLevel = 'easy' | 'medium' | 'hard';
export const BOT_LEVELS: readonly BotLevel[] = ['easy', 'medium', 'hard'];

export interface BotDecision {
  readonly action: Action;
  /** The RNG state after the decision. Only Hard uses randomness. */
  readonly rng: RngState;
}

/**
 * Decides a bot's move from its PlayerView: the same information a human player has, so bots
 * can't see other hands or the deck. Returns `null` when the bot has nothing to do (not its turn,
 * or between rounds with no re-entry to make). Bots never send TIMEOUT or NEXT_ROUND.
 *
 * - **Easy:** calls Show as soon as it may; otherwise drops every card of its highest-value rank
 *   and draws from the closed pile.
 * - **Medium:** picks the drop that leaves the lowest expected hand (prefers multi-card and
 *   matching drops, keeps jokers), takes the open card when it's low or makes a pair, and calls
 *   Show only with a very low hand or when every opponent still holds several cards.
 * - **Hard:** like Medium, but estimates card values from what's still unseen and calls Show only
 *   when a simulation of opponents' hands says a Bad Show is unlikely.
 */
export function chooseBotAction(
  view: PlayerView,
  level: BotLevel,
  rng: RngState,
): BotDecision | null {
  const playerId = view.you;

  if (view.phase === 'ROUND_END') {
    return view.canReenter ? { action: { type: 'REENTER', playerId }, rng } : null;
  }
  if (view.currentPlayerId !== playerId) return null;

  const ctx = new BotContext(view, level);

  if (view.phase === 'AWAITING_DRAW') return { action: ctx.chooseDraw(), rng };

  if (view.hand.length === 0) return { action: { type: 'SHOW', playerId }, rng };
  let show: boolean;
  [show, rng] = ctx.shouldShow(rng);
  if (show) return { action: { type: 'SHOW', playerId }, rng };
  return { action: { type: 'DROP', playerId, cardIds: ctx.chooseDrop() }, rng };
}

/** Hard: call Show only if the simulated chance of a Bad Show is below this... */
const HARD_MAX_BAD_SHOW_RISK = 0.15;
/** ...which rises by this much for every turn each player has had this round... */
const HARD_RISK_PER_TURN = 0.01;
/** ...up to this cap. */
const HARD_MAX_RISK_CAP = 0.7;
/** Medium: after this many turns per player, call Show whenever allowed. */
const MEDIUM_PATIENCE = 12;
/**
 * Stall breaker for every level: after this many turns per player in one round, call Show
 * whenever allowed and always draw from the closed pile. Guarantees bot-only rounds end.
 */
const STALL_TURNS = 30;
const HARD_SIMULATIONS = 150;
/** How much a pickup that pairs with the hand is worth, as a fraction of an average card. */
const PAIR_BONUS = 0.8;

/**
 * When within the Show limit, draw from the closed pile (rather than take an open card that would
 * push the hand over the limit) if at least this share of possible draws keeps it under.
 */
const CLOSED_GAMBLE_MIN_CHANCE = 0.2;

class BotContext {
  /** Values the bot expects a closed-pile card could have: what's unseen (Hard) or a full deck. */
  private readonly drawPool: number[];
  private readonly expectedDraw: number;

  constructor(
    private readonly view: PlayerView,
    private readonly level: BotLevel,
  ) {
    this.drawPool = level === 'hard' ? this.unseenValues() : this.fullDeckValues();
    if (this.drawPool.length === 0) this.drawPool = this.fullDeckValues();
    this.expectedDraw = mean(this.drawPool);
  }

  // ---- Show -----------------------------------------------------------------

  shouldShow(rng: RngState): [boolean, RngState] {
    const { view } = this;
    if (!view.canShow) return [false, rng];
    if (this.level === 'easy') return [true, rng];

    // Long rounds make every bot bolder, so two careful bots can't stall a round forever.
    const turnsPerPlayer = this.turnsPerPlayer();
    if (turnsPerPlayer >= STALL_TURNS) return [true, rng];

    const opponents = this.opponents();
    if (this.level === 'medium') {
      const fewestCards = Math.min(...opponents.map((p) => p.cardCount));
      return [view.handTotal <= 2 || fewestCards >= 3 || turnsPerPlayer >= MEDIUM_PATIENCE, rng];
    }
    const [risk, next] = this.badShowRisk(rng);
    const maxRisk = Math.min(
      HARD_MAX_RISK_CAP,
      HARD_MAX_BAD_SHOW_RISK + HARD_RISK_PER_TURN * turnsPerPlayer,
    );
    return [risk < maxRisk, next];
  }

  /**
   * Monte Carlo estimate of P(some opponent's total ≤ mine). Each unknown opponent card is
   * modelled as the lower of two random unseen cards, since players hold on to low cards.
   */
  private badShowRisk(rng: RngState): [number, RngState] {
    const pool = this.unseenValues();
    const mine = this.view.handTotal;
    if (pool.length === 0) return [1, rng];

    const opponents = this.opponents().map((p) => ({
      known: p.knownCards.reduce((sum, c) => sum + this.value(c), 0),
      unknown: Math.max(0, p.cardCount - p.knownCards.length),
    }));

    let bad = 0;
    for (let s = 0; s < HARD_SIMULATIONS; s++) {
      let isBad = false;
      for (const opp of opponents) {
        let total = opp.known;
        for (let k = 0; k < opp.unknown && total <= mine; k++) {
          let a: number;
          let b: number;
          [a, rng] = randomInt(rng, pool.length);
          [b, rng] = randomInt(rng, pool.length);
          total += Math.min(pool[a]!, pool[b]!);
        }
        if (total <= mine) {
          isBad = true;
          break;
        }
      }
      if (isBad) bad++;
    }
    return [bad / HARD_SIMULATIONS, rng];
  }

  // ---- Drop -----------------------------------------------------------------

  chooseDrop(): string[] {
    const groups = [...groupByRank(this.view.hand).values()];

    if (this.level === 'easy') {
      const highest = groups.reduce((best, g) =>
        this.value(g[0]!) > this.value(best[0]!) ? g : best,
      );
      return highest.map((c) => c.id);
    }

    // Expected hand total after dropping each group (and drawing, unless it's a matching drop).
    const top = this.view.openPile[this.view.openPile.length - 1];
    // The dealer's start card counts too, so turn 1 can be a matching drop.
    const matchKey: RankKey | null = top ? rankKey(top.cards[0]!) : null;
    const bestPickup = top ? Math.min(...top.cards.map((c) => this.value(c))) : Infinity;
    const drawCost = Math.min(this.expectedDraw, bestPickup);

    const scored = groups.map((g) => {
      const dropped = g.reduce((sum, c) => sum + this.value(c), 0);
      const isMatch = rankKey(g[0]!) === matchKey;
      return { g, after: this.view.handTotal - dropped + (isMatch ? 0 : drawCost), isMatch };
    });
    scored.sort(
      (a, b) =>
        a.after - b.after ||
        b.g.length - a.g.length || // shed more cards
        Number(b.isMatch) - Number(a.isMatch),
    );
    return scored[0]!.g.map((c) => c.id);
  }

  // ---- Draw -----------------------------------------------------------------

  chooseDraw(): Action {
    const { view } = this;
    const playerId = view.you;
    const closed: Action = { type: 'DRAW', playerId, source: 'closed' };
    const pickable = view.pickableCards;
    if (pickable.length === 0) return closed;

    const handKeys = new Set(view.hand.map(rankKey));
    const ranked = pickable
      .map((c) => {
        const pairs = handKeys.has(rankKey(c)) && this.value(c) > 0;
        const gain =
          this.expectedDraw - this.value(c) + (pairs ? PAIR_BONUS * this.expectedDraw : 0);
        return { c, gain };
      })
      .sort((a, b) => b.gain - a.gain);
    const best = ranked[0]!;
    const open: Action = { type: 'DRAW', playerId, source: 'open', cardId: best.c.id };

    if (view.closedCount === 0) return open;
    // Easy always draws blind. So does everyone in a stalled round: fresh cards break loops.
    if (this.level === 'easy' || this.turnsPerPlayer() >= STALL_TURNS) return closed;

    // Near the Show limit, what matters is staying under it, not the average card.
    const { showLimit } = view.config;
    if (showLimit !== 'any') {
      const total = view.handTotal; // already reduced by this turn's drop
      const lowest = [...pickable].sort((a, b) => this.value(a) - this.value(b))[0]!;
      if (total + this.value(lowest) <= showLimit) {
        return { type: 'DRAW', playerId, source: 'open', cardId: lowest.id };
      }
      if (total <= showLimit) {
        const room = showLimit - total;
        const chance = this.drawPool.filter((v) => v <= room).length / this.drawPool.length;
        if (chance >= CLOSED_GAMBLE_MIN_CHANCE) return closed;
      }
    }
    return best.gain > 0.5 ? open : closed;
  }

  // ---- Helpers --------------------------------------------------------------

  private value(card: Card): number {
    return cardValue(card, this.view.openJoker, this.view.config);
  }

  private opponents() {
    return this.view.players.filter((p) => p.id !== this.view.you && p.status === 'active');
  }

  private turnsPerPlayer(): number {
    return this.view.turnNumber / Math.max(1, this.activeCount());
  }

  private activeCount(): number {
    return this.view.players.filter((p) => p.status === 'active').length;
  }

  private fullDeckValues(): number[] {
    return buildDeck(1).map((c) => this.value(c));
  }

  /** Values of cards this bot hasn't seen: not in its hand, the open pile, or others' known cards. */
  private unseenValues(): number[] {
    const { view } = this;
    const seen = new Set<string>([
      view.openJoker.id,
      ...view.hand.map((c) => c.id),
      ...view.openPile.flatMap((g) => g.cards.map((c) => c.id)),
      ...view.players.flatMap((p) => (p.id === view.you ? [] : p.knownCards.map((c) => c.id))),
    ]);
    return buildDeck(deckCountFor(this.activeCount()))
      .filter((c) => !seen.has(c.id))
      .map((c) => this.value(c));
  }
}

function groupByRank(hand: readonly Card[]): Map<RankKey, Card[]> {
  const groups = new Map<RankKey, Card[]>();
  for (const card of hand) {
    const key = rankKey(card);
    groups.set(key, [...(groups.get(key) ?? []), card]);
  }
  return groups;
}

function mean(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;
}
