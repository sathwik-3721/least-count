import { suitColor } from './deck';
import type { RuleConfig } from './RuleConfig';
import type { Card, PlayerId, ShowOutcome, StandardCard } from './types';

type ValueRules = Pick<RuleConfig, 'faceCardValues' | 'openJokerScope'>;

/** True if the card is worth 0 this round: a printed joker, or a card of the Open Joker's rank in scope. */
export function isWild(
  card: Card,
  openJoker: StandardCard,
  scope: RuleConfig['openJokerScope'],
): boolean {
  if (card.kind === 'joker') return true;
  if (card.rank !== openJoker.rank) return false;
  return scope === 'allSuits' || suitColor(card.suit) === suitColor(openJoker.suit);
}

/** Point value of one card this round. Ace = 1, 2–10 face value, J/Q/K per config, wild = 0. */
export function cardValue(card: Card, openJoker: StandardCard, rules: ValueRules): number {
  if (isWild(card, openJoker, rules.openJokerScope)) return 0;
  if (card.kind === 'joker') return 0;
  if (card.rank <= 10) return card.rank;
  return rules.faceCardValues === 'flat' ? 10 : card.rank;
}

export function handTotal(
  hand: readonly Card[],
  openJoker: StandardCard,
  rules: ValueRules,
): number {
  return hand.reduce((sum, card) => sum + cardValue(card, openJoker, rules), 0);
}

/** Whether a hand total is low enough to call Show under the host's Show limit. */
export function isWithinShowLimit(total: number, showLimit: RuleConfig['showLimit']): boolean {
  return showLimit === 'any' || total <= showLimit;
}

export interface ShowInput {
  readonly callerId: PlayerId;
  /** Every player in the round (including the caller), in seat order. */
  readonly hands: readonly { readonly playerId: PlayerId; readonly hand: readonly Card[] }[];
  readonly openJoker: StandardCard;
  readonly config: RuleConfig;
}

export interface ShowScore {
  readonly outcome: ShowOutcome;
  /** Same order as `ShowInput.hands`. */
  readonly entries: readonly {
    readonly playerId: PlayerId;
    readonly handTotal: number;
    readonly points: number;
  }[];
}

/**
 * Scores a Show.
 * - Good Show (caller strictly lowest): caller +0, everyone else + their hand total.
 * - Bad Show (anyone else ≤ caller): caller + penalty; every other player tied for the
 *   lowest total +0; the rest + their hand total.
 */
export function scoreShow({ callerId, hands, openJoker, config }: ShowInput): ShowScore {
  const totals = hands.map(({ playerId, hand }) => ({
    playerId,
    handTotal: handTotal(hand, openJoker, config),
  }));
  const caller = totals.find((t) => t.playerId === callerId);
  if (!caller) throw new Error(`Show caller ${callerId} is not in the round`);

  const others = totals.filter((t) => t.playerId !== callerId);
  const lowestOther = Math.min(...others.map((t) => t.handTotal));
  const outcome: ShowOutcome = lowestOther > caller.handTotal ? 'good' : 'bad';

  const penalty =
    config.wrongShowPenalty === 'double' ? caller.handTotal * 2 : config.wrongShowPenalty;

  const entries = totals.map((t) => {
    let points: number;
    if (t.playerId === callerId) points = outcome === 'good' ? 0 : penalty;
    else if (outcome === 'bad' && t.handTotal === lowestOther) points = 0;
    else points = t.handTotal;
    return { ...t, points };
  });

  return { outcome, entries };
}
