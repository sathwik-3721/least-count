import { describe, expect, it } from 'vitest';
import { cardValue, handTotal, isWild, isWithinShowLimit, scoreShow } from './AutoScoreEngine';
import { DEFAULT_RULES, resolveRuleConfig, type RuleConfig } from './RuleConfig';
import { card, cards } from './testing';
import type { StandardCard } from './types';

const joker = (label: string) => card(label) as StandardCard;

describe('cardValue', () => {
  const openJoker = joker('7H');
  const flat = { faceCardValues: 'flat', openJokerScope: 'allSuits' } as const;
  const ranked = { faceCardValues: 'ranked', openJokerScope: 'allSuits' } as const;

  it.each([
    ['AS', flat, 1],
    ['5C', flat, 5],
    ['10D', flat, 10],
    ['JS', flat, 10],
    ['QD', flat, 10],
    ['KC', flat, 10],
    ['JS', ranked, 11],
    ['QD', ranked, 12],
    ['KC', ranked, 13],
    ['JK', flat, 0],
    ['7S', flat, 0],
    ['7H', flat, 0],
  ] as const)('%s with %o = %i', (label, rules, value) => {
    expect(cardValue(card(label), openJoker, rules)).toBe(value);
  });

  it('same-color scope only makes the Open Joker rank wild in its color', () => {
    const red7 = joker('7H');
    expect(isWild(card('7D'), red7, 'sameColor')).toBe(true);
    expect(isWild(card('7S'), red7, 'sameColor')).toBe(false);
    expect(isWild(card('7C'), red7, 'allSuits')).toBe(true);
    expect(cardValue(card('7S'), red7, { ...DEFAULT_RULES, openJokerScope: 'sameColor' })).toBe(7);
  });

  it('sums a hand', () => {
    expect(handTotal(cards('AS', 'KD', '7C', 'JK', '3H'), openJoker, flat)).toBe(14);
  });
});

describe('isWithinShowLimit', () => {
  it.each([
    [5, 5, true],
    [6, 5, false],
    [7, 7, true],
    [10, 10, true],
    [11, 10, false],
    [80, 'any', true],
  ] as const)('total %i with limit %s → %s', (total, limit, expected) => {
    expect(isWithinShowLimit(total, limit)).toBe(expected);
  });
});

describe('scoreShow', () => {
  const openJoker = joker('QS');
  const run = (hands: Record<string, string[]>, config: Partial<RuleConfig> = {}) =>
    scoreShow({
      callerId: 'a',
      hands: Object.entries(hands).map(([playerId, labels]) => ({
        playerId,
        hand: cards(...labels),
      })),
      openJoker,
      config: resolveRuleConfig(config),
    });
  const points = (r: ReturnType<typeof run>) =>
    Object.fromEntries(r.entries.map((e) => [e.playerId, e.points]));

  it('Good Show: caller strictly lowest gets 0, others add their totals', () => {
    const r = run({ a: ['AS', '2C'], b: ['4H'], c: ['KD', '9S'] });
    expect(r.outcome).toBe('good');
    expect(points(r)).toEqual({ a: 0, b: 4, c: 19 });
  });

  it('wild cards count as 0 when scoring', () => {
    const r = run({ a: ['3S'], b: ['QH', 'JK', '4C'] });
    expect(r.entries.find((e) => e.playerId === 'b')!.handTotal).toBe(4);
    expect(r.outcome).toBe('good');
  });

  it.each([
    [25, 25],
    [40, 40],
    ['double', 8],
  ] as const)('Bad Show penalty %s → caller gets %i', (penalty, expected) => {
    const r = run({ a: ['4S'], b: ['2H'], c: ['9D'] }, { wrongShowPenalty: penalty });
    expect(r.outcome).toBe('bad');
    expect(points(r)).toEqual({ a: expected, b: 0, c: 9 });
  });

  it('a tie with the caller is a Bad Show', () => {
    const r = run({ a: ['4S'], b: ['4H'], c: ['9D'] });
    expect(r.outcome).toBe('bad');
    expect(points(r)).toEqual({ a: 25, b: 0, c: 9 });
  });

  it('Bad Show: everyone tied for the lowest total gets 0', () => {
    const r = run({ a: ['5S'], b: ['3H'], c: ['2D', 'AC'], d: ['4C'] });
    expect(points(r)).toEqual({ a: 25, b: 0, c: 0, d: 4 });
  });

  it('Bad Show: only the lowest other player gets 0, not everyone below the caller', () => {
    const r = run({ a: ['5S'], b: ['2H'], c: ['4D'] });
    expect(points(r)).toEqual({ a: 25, b: 0, c: 4 });
  });
});
