import {
  cardLabel,
  isWild,
  rankKey,
  rankLabel,
  type Action,
  type Card,
  type PlayerId,
  type PlayerView,
  type PublicPlayer,
} from '@least-count/engine';
import { formatLogEntry, type LogEntry } from '@least-count/protocol';

/** Small read-only helpers over a PlayerView, for the table UI. */

/** Sorted by rank (A to K), printed jokers last. Keeps cards of one rank together. */
export function sortHand(cards: readonly Card[]): Card[] {
  const order = (c: Card) => {
    const key = rankKey(c);
    return key === 'JOKER' ? 99 : key;
  };
  const suit = (c: Card) => (c.kind === 'standard' ? 'SHDC'.indexOf(c.suit) : 0);
  return [...cards].sort((a, b) => order(a) - order(b) || suit(a) - suit(b));
}

export function isWildIn(view: PlayerView, card: Card): boolean {
  return isWild(card, view.openJoker, view.config.openJokerScope);
}

/** True if dropping these cards now is a matching drop (no draw). Mirrors the engine rule. */
export function isMatchingSelection(view: PlayerView, cards: readonly Card[]): boolean {
  const top = view.openPile.at(-1);
  const first = cards[0];
  return (
    view.phase === 'AWAITING_ACTION' &&
    first !== undefined &&
    top !== undefined &&
    rankKey(top.cards[0]!) === rankKey(first)
  );
}

/** A hint (solo) in words: the cards it picked are selected too, so the text names them. */
export function hintText(view: PlayerView, action: Action): string | null {
  const labels = (ids: readonly string[], from: readonly Card[]) =>
    from
      .filter((c) => ids.includes(c.id))
      .map(cardLabel)
      .join(' ');
  switch (action.type) {
    case 'SHOW':
      return 'Hint: call Show';
    case 'DROP':
      return `Hint: drop ${labels(action.cardIds, view.hand)}`;
    case 'DRAW':
      return action.source === 'closed'
        ? 'Hint: draw from the closed pile'
        : `Hint: take ${labels([action.cardId], view.pickableCards)} from the open pile`;
    default:
      return null;
  }
}

/** What the Drop button says for this selection, and whether it's a matching drop. */
export function dropLabel(
  view: PlayerView,
  cards: readonly Card[],
): { text: string; matching: boolean } {
  const first = cards[0];
  if (!first) return { text: 'Select cards to drop', matching: false };
  const what =
    cards.length === 1
      ? cardLabel(first)
      : `${cards.length} × ${first.kind === 'joker' ? 'Joker' : rankLabel(first.rank)}`;
  return isMatchingSelection(view, cards)
    ? { text: `Match ${what} · no draw`, matching: true }
    : { text: `Drop ${what}`, matching: false };
}

/** Cards in the hand of the same rank as the current selection, not yet picked. */
export function sameRankIds(hand: readonly Card[], selected: readonly Card[]): Set<string> {
  const first = selected[0];
  if (!first) return new Set();
  const picked = new Set(selected.map((c) => c.id));
  return new Set(
    hand.filter((c) => !picked.has(c.id) && rankKey(c) === rankKey(first)).map((c) => c.id),
  );
}

/**
 * Show needs a press-and-hold when there's no Show limit and the hand is over 10: a Bad Show is
 * likely there, so a stray tap shouldn't call it.
 */
export function showNeedsHold(view: PlayerView): boolean {
  return view.config.showLimit === 'any' && view.handTotal > 10;
}

/**
 * Tapping a card in the hand: toggles it if it's the same rank as the selection, otherwise
 * starts a new selection with just that card (a drop must be one rank).
 */
export function toggleSelection(selected: readonly Card[], card: Card): Card[] {
  if (selected.some((c) => c.id === card.id)) return selected.filter((c) => c.id !== card.id);
  const first = selected[0];
  return first && rankKey(first) === rankKey(card) ? [...selected, card] : [card];
}

export function playerById(view: PlayerView, id: PlayerId | null): PublicPlayer | undefined {
  return view.players.find((p) => p.id === id);
}

/** Opponents in seat order starting after you, so the table reads clockwise from your left. */
export function opponentsInSeatOrder(view: PlayerView): PublicPlayer[] {
  const me = view.players.findIndex((p) => p.id === view.you);
  return [...view.players.slice(me + 1), ...view.players.slice(0, me)];
}

/** A log entry as this player reads it ("You dropped 7♠" / "Ravi dropped 7♠"). */
export function logText(view: PlayerView, entry: LogEntry): string {
  return formatLogEntry(entry, view.you, (id) => playerById(view, id)?.name ?? 'Someone');
}

/** You're eliminated and can't come back this match: you can only watch. */
export function isOut(view: PlayerView): boolean {
  return playerById(view, view.you)?.status === 'eliminated' && !view.canReenter;
}

/**
 * The order cards leave the deck in a deal: one at a time round the table from the dealer's left,
 * `cardsPerPlayer` times, skipping anyone who is out. For the deal animation.
 */
export function dealOrder(view: PlayerView): PlayerId[] {
  const n = view.players.length;
  const dealer = view.players.findIndex((p) => p.id === view.dealerId);
  const inPlay: PlayerId[] = [];
  for (let i = 1; i <= n; i++) {
    const p = view.players[(dealer + i) % n];
    if (p && p.status !== 'eliminated') inPlay.push(p.id);
  }
  const order: PlayerId[] = [];
  for (let round = 0; round < view.config.cardsPerPlayer; round++) order.push(...inPlay);
  return order;
}
