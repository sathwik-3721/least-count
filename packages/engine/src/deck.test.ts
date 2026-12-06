import { describe, expect, it } from 'vitest';
import { buildDeck, cardLabel, deckCountFor } from './deck';
import { card } from './testing';

describe('deck', () => {
  it.each([
    [1, 54, 2],
    [2, 108, 4],
  ])('%i deck(s) = %i cards with %i printed jokers and unique ids', (decks, size, jokers) => {
    const deck = buildDeck(decks);
    expect(deck).toHaveLength(size);
    expect(deck.filter((c) => c.kind === 'joker')).toHaveLength(jokers);
    expect(new Set(deck.map((c) => c.id)).size).toBe(size);
  });

  it.each([
    [2, 1],
    [4, 1],
    [5, 2],
    [8, 2],
  ])('%i players use %i deck(s)', (players, decks) => {
    expect(deckCountFor(players)).toBe(decks);
  });

  it('labels cards', () => {
    expect(cardLabel(card('QH'))).toBe('Q♥');
    expect(cardLabel(card('10S'))).toBe('10♠');
    expect(cardLabel(card('JK'))).toBe('Joker');
  });
});
