import type { Card, Rank, RankKey, StandardCard, Suit } from './types';

export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
export const RANKS: readonly Rank[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
/** Printed jokers per 52-card deck. */
export const JOKERS_PER_DECK = 2;

/** 1 deck for 2–4 players, 2 decks for 5–8. */
export function deckCountFor(playerCount: number): 1 | 2 {
  return playerCount <= 4 ? 1 : 2;
}

/** Builds `deckCount` full decks (52 cards + 2 printed jokers each), in a fixed order. */
export function buildDeck(deckCount: number): Card[] {
  const cards: Card[] = [];
  for (let deck = 0; deck < deckCount; deck++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        cards.push({ kind: 'standard', id: `${deck}-${suit}${rank}`, suit, rank });
      }
    }
    for (let j = 1; j <= JOKERS_PER_DECK; j++) {
      cards.push({ kind: 'joker', id: `${deck}-JK${j}` });
    }
  }
  return cards;
}

export function suitColor(suit: Suit): 'red' | 'black' {
  return suit === 'H' || suit === 'D' ? 'red' : 'black';
}

export function rankKey(card: Card): RankKey {
  return card.kind === 'joker' ? 'JOKER' : card.rank;
}

export function isStandard(card: Card): card is StandardCard {
  return card.kind === 'standard';
}

const RANK_LABELS: Record<Rank, string> = {
  1: 'A',
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
};
const SUIT_SYMBOLS: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };

export function rankLabel(rank: Rank): string {
  return RANK_LABELS[rank];
}

/** Short human label, e.g. `Q♥` or `Joker`. For logs, tests and accessibility text. */
export function cardLabel(card: Card): string {
  return card.kind === 'joker' ? 'Joker' : `${RANK_LABELS[card.rank]}${SUIT_SYMBOLS[card.suit]}`;
}
