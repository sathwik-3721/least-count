import {
  isWild,
  rankKey,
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
    top.playerId !== null &&
    rankKey(top.cards[0]!) === rankKey(first)
  );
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
