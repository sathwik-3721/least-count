import { describe, expect, it } from 'vitest';
import { nextRandom, randomInt, seedRng, shuffle } from './rng';

describe('rng', () => {
  it('produces the same sequence for the same seed', () => {
    const run = (seed: number) => {
      let s = seedRng(seed);
      const out: number[] = [];
      for (let i = 0; i < 5; i++) {
        let v: number;
        [v, s] = nextRandom(s);
        out.push(v);
      }
      return out;
    };
    expect(run(42)).toEqual(run(42));
    expect(run(42)).not.toEqual(run(43));
  });

  it('keeps values in range', () => {
    let s = seedRng(7);
    for (let i = 0; i < 1000; i++) {
      let v: number;
      [v, s] = randomInt(s, 6);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('shuffle returns a permutation and does not change the input', () => {
    const input = Array.from({ length: 54 }, (_, i) => i);
    const [out] = shuffle(input, seedRng(1));
    expect(out).not.toEqual(input);
    expect([...out].sort((a, b) => a - b)).toEqual(input);
    expect(input[0]).toBe(0);
  });

  it('takes a four-word seed, and its state survives a JSON round trip', () => {
    const s = seedRng([1, 2, 3, 0xffffffff]);
    expect(s).not.toEqual(seedRng([1, 2, 3, 0xfffffffe]));
    const copy = JSON.parse(JSON.stringify(s)) as typeof s;
    expect(shuffle([1, 2, 3, 4, 5, 6, 7, 8], copy)).toEqual(shuffle([1, 2, 3, 4, 5, 6, 7, 8], s));
    for (const w of s) expect(Number.isInteger(w) && w >= 0 && w < 2 ** 32).toBe(true);
  });

  it('rejects bad arguments', () => {
    expect(() => seedRng(Number.NaN)).toThrow(RangeError);
    expect(() => seedRng([])).toThrow(RangeError);
    expect(() => seedRng([1, 2, 3, 4, 5])).toThrow(RangeError);
    expect(() => randomInt(seedRng(1), 0)).toThrow(RangeError);
  });
});
