/** WCAG 2.x contrast helpers, used by contrast.test.ts to check the theme tokens. */

/** Reads every `--color-name: #rrggbb;` declaration from the CSS `@theme` block. */
export function parseThemeColors(css: string): Record<string, string> {
  const theme = /@theme[^{]*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
  const colors: Record<string, string> = {};
  for (const [, name, hex] of theme.matchAll(/--color-([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    colors[name!] = hex!.toLowerCase();
  }
  return colors;
}

function relativeLuminance(hex: string): number {
  const channel = (offset: number) => {
    const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

/** AA thresholds: 4.5 for body text, 3 for large text and UI parts (outlines, icons). */
export const AA_TEXT = 4.5;
export const AA_UI = 3;

export interface ContrastPair {
  fg: string;
  bg: string;
  min: number;
  use: string;
}

const text = (fg: string, bgs: string[], use: string): ContrastPair[] =>
  bgs.map((bg) => ({ fg, bg, min: AA_TEXT, use }));
const ui = (fg: string, bgs: string[], use: string): ContrastPair[] =>
  bgs.map((bg) => ({ fg, bg, min: AA_UI, use }));

/** Everything text sits on: panels, both table cloths, and the lounge with its glass cards. */
const SURFACES = [
  'bg',
  'panel',
  'panel-raised',
  'felt',
  'felt-edge',
  'vip',
  'vip-edge',
  'lounge',
  'glass',
];

/** Every foreground/background pairing the UI uses. Add new pairs here as components grow. */
export const CONTRAST_PAIRS: ContrastPair[] = [
  ...text('text', SURFACES, 'main text'),
  ...text('text-muted', SURFACES, 'secondary text'),
  ...text('primary', SURFACES, 'marigold labels, turn marker'),
  ...text('valid', SURFACES, 'mint labels and outlined pills'),
  ...text('danger', SURFACES, 'danger button and penalty text'),
  ...text('joker', SURFACES, 'Open Joker labels'),
  ...text('on-primary', ['primary', 'primary-hover'], 'text on SHOW and primary buttons'),
  ...text('on-danger', ['danger'], 'text on danger pills'),
  ...text('on-joker', ['joker'], 'text on joker pills and badge'),
  ...text('bg', ['valid'], 'Take badge, same-rank hint, match drop-zone label'),
  ...ui('primary', ['panel-border'], 'turn timer ring on its track'),
  ...ui('danger', ['panel-border'], 'turn timer ring in the last seconds'),
  ...ui('text-muted', ['panel', 'panel-raised', 'bg'], 'scrollbar thumb on hover'),
  ...text('text', ['panel-border'], 'selected option in a disabled Segmented'),
  ...text('suit-black', ['card-face'], 'spades and clubs'),
  ...text('suit-red', ['card-face'], 'hearts and diamonds'),
  ...text('suit-club-4c', ['card-face'], 'four-color clubs'),
  ...text('suit-diamond-4c', ['card-face'], 'four-color diamonds'),
  ...text('joker-ink', ['card-face'], 'printed joker ink'),
  ...ui(
    'back-line',
    ['back-emerald', 'back-midnight', 'back-burgundy'],
    'card back pattern and emblem',
  ),
  ...ui('card-face', SURFACES, 'card edge against the table'),
  ...text('gold', ['lounge', 'glass', 'vip', 'vip-edge'], 'lounge title rule and accents'),
  ...ui('vip-ring', ['vip-edge'], 'VIP Lounge table rail'),
];
