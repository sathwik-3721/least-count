import type { Card, Rank, Suit } from '@least-count/engine';

/** Card names and suit colors, shared by <Card> and later by screens that describe cards. */

export const SUIT_NAMES: Record<Suit, string> = {
  S: 'spades',
  H: 'hearts',
  D: 'diamonds',
  C: 'clubs',
};

/** Fill color for a suit, as a CSS variable from the theme. */
export function suitFill(suit: Suit, fourColor: boolean): string {
  if (fourColor && suit === 'C') return 'var(--color-suit-club-4c)';
  if (fourColor && suit === 'D') return 'var(--color-suit-diamond-4c)';
  return suit === 'H' || suit === 'D' ? 'var(--color-suit-red)' : 'var(--color-suit-black)';
}

const RANK_NAMES: Partial<Record<Rank, string>> = { 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' };

/** What a screen reader hears, e.g. "Queen of hearts, wild (worth 0)". */
export function cardAccessibleName(card: Card | undefined, wild = false): string {
  if (!card) return 'Face-down card';
  const name =
    card.kind === 'joker'
      ? 'Joker'
      : `${RANK_NAMES[card.rank] ?? String(card.rank)} of ${SUIT_NAMES[card.suit]}`;
  return wild || card.kind === 'joker' ? `${name}, wild (worth 0)` : name;
}
