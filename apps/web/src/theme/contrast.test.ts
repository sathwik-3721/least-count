import { describe, expect, it } from 'vitest';
import css from '../index.css?raw';
import { CONTRAST_PAIRS, contrastRatio, parseThemeColors } from './contrast';

const colors = parseThemeColors(css);

describe('theme tokens', () => {
  it('parses the @theme colors', () => {
    expect(colors.bg).toBe('#0d1210');
    expect(colors.primary).toBe('#f2b544');
  });

  it('computes WCAG contrast ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBe(1);
  });

  it('every pair names colors that exist', () => {
    const missing = CONTRAST_PAIRS.flatMap(({ fg, bg }) => [fg, bg]).filter((c) => !colors[c]);
    expect(missing).toEqual([]);
  });

  it('every text and UI pair passes WCAG AA', () => {
    const failures = CONTRAST_PAIRS.map((pair) => ({
      ...pair,
      ratio: Number(contrastRatio(colors[pair.fg]!, colors[pair.bg]!).toFixed(2)),
    }))
      .filter(({ ratio, min }) => ratio < min)
      .map(({ fg, bg, ratio, min, use }) => `${fg} on ${bg}: ${ratio} < ${min} (${use})`);
    expect(failures).toEqual([]);
  });
});
