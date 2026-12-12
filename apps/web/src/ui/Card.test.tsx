import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Card as CardData } from '@least-count/engine';
import { Card } from './Card';
import { cardAccessibleName } from './cardText';
import { CardBackContext, type CardBackStyle } from './cardBackStyle';

const queenOfHearts: CardData = { kind: 'standard', id: '1-H12', suit: 'H', rank: 12 };
const tenOfClubs: CardData = { kind: 'standard', id: '1-C10', suit: 'C', rank: 10 };
const joker: CardData = { kind: 'joker', id: '1-JK1' };

describe('cardAccessibleName', () => {
  it('names cards the way a player would say them', () => {
    expect(cardAccessibleName(queenOfHearts)).toBe('Queen of hearts');
    expect(cardAccessibleName({ kind: 'standard', id: 'x', suit: 'S', rank: 1 })).toBe(
      'Ace of spades',
    );
    expect(cardAccessibleName(tenOfClubs, true)).toBe('10 of clubs, wild (worth 0)');
    expect(cardAccessibleName(joker)).toBe('Joker, wild (worth 0)');
    expect(cardAccessibleName(undefined)).toBe('Face-down card');
  });
});

describe('<Card>', () => {
  it('shows the rank and suit color', () => {
    const html = renderToStaticMarkup(<Card card={queenOfHearts} />);
    expect(html).toContain('aria-label="Queen of hearts"');
    expect(html).toContain('>Q</text>');
    expect(html).toContain('var(--color-suit-red)');
  });

  it('uses green clubs in the four-color deck', () => {
    expect(renderToStaticMarkup(<Card card={tenOfClubs} />)).toContain('var(--color-suit-black)');
    expect(renderToStaticMarkup(<Card card={tenOfClubs} fourColor />)).toContain(
      'var(--color-suit-club-4c)',
    );
  });

  it('marks wild cards with a glow and badge, not color alone', () => {
    const plain = renderToStaticMarkup(<Card card={tenOfClubs} />);
    const wild = renderToStaticMarkup(<Card card={tenOfClubs} wild />);
    expect(plain).not.toContain('shadow-glow-joker');
    expect(wild).toContain('shadow-glow-joker');
    expect(wild).toContain('var(--color-on-joker)'); // the star badge
  });

  it('hides the face when face down', () => {
    const html = renderToStaticMarkup(<Card card={queenOfHearts} faceDown />);
    expect(html).toContain('aria-label="Face-down card"');
    expect(html).not.toContain('>Q</text>');
  });

  it('gives every card back its own pattern id', () => {
    const html = renderToStaticMarkup(
      <>
        <Card />
        <Card />
      </>,
    );
    const ids = [...html.matchAll(/<pattern id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });
});

describe('card backs', () => {
  const back = (style?: CardBackStyle) =>
    renderToStaticMarkup(
      <CardBackContext value={style ?? 'emerald'}>
        <Card faceDown />
      </CardBackContext>,
    );

  it("draws the player's chosen back, from context", () => {
    expect(back('emerald')).toContain('var(--color-back-emerald)');
    expect(back('midnight')).toContain('var(--color-back-midnight)');
    expect(back('burgundy')).toContain('var(--color-back-burgundy)');
  });

  it('lets a `back` prop override the context (the picker previews)', () => {
    const html = renderToStaticMarkup(<Card faceDown back="midnight" />);
    expect(html).toContain('var(--color-back-midnight)');
  });
});
