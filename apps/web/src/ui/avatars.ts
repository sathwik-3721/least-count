/** The 12 avatar looks, drawn by `<Avatar>`. Order matters: saved prefs and seats store the index. */
export interface AvatarLook {
  readonly name: string;
  readonly skin: string;
  readonly hair:
    'short' | 'sidepart' | 'curly' | 'long' | 'bob' | 'ponytail' | 'bun' | 'spiky' | 'shaved';
  readonly hairColor: string;
  readonly shirt: string;
  readonly bg: string;
  readonly extra: 'none' | 'glasses' | 'beard' | 'bindi' | 'earrings';
}

// Backgrounds stay in the Emerald Royale family: emerald, charcoal, muted gold, teal, plum.
const EMERALD = '#1f5a43';
const CHARCOAL = '#2b3330';
const GOLD = '#8a6a2c';
const TEAL = '#25525a';
const PLUM = '#4a3346';
const SAGE = '#4b6250';

export const AVATARS: readonly AvatarLook[] = [
  {
    name: 'Classic',
    skin: '#c68a5e',
    hair: 'short',
    hairColor: '#1f1a17',
    shirt: '#e5b85c',
    bg: EMERALD,
    extra: 'none',
  },
  {
    name: 'Braids',
    skin: '#8d5a3b',
    hair: 'long',
    hairColor: '#17120f',
    shirt: '#83d6b0',
    bg: CHARCOAL,
    extra: 'earrings',
  },
  {
    name: 'Scholar',
    skin: '#e2b48f',
    hair: 'sidepart',
    hairColor: '#5a3a22',
    shirt: '#304039',
    bg: GOLD,
    extra: 'glasses',
  },
  {
    name: 'Curls',
    skin: '#6b4329',
    hair: 'curly',
    hairColor: '#1b1411',
    shirt: '#b69af2',
    bg: TEAL,
    extra: 'none',
  },
  {
    name: 'Sunrise',
    skin: '#b5754a',
    hair: 'bun',
    hairColor: '#2a1d16',
    shirt: '#f06a61',
    bg: SAGE,
    extra: 'bindi',
  },
  {
    name: 'Uncle',
    skin: '#a8714c',
    hair: 'shaved',
    hairColor: '#3b3532',
    shirt: '#123d2e',
    bg: GOLD,
    extra: 'beard',
  },
  {
    name: 'Spark',
    skin: '#f0c9a6',
    hair: 'spiky',
    hairColor: '#c47a2c',
    shirt: '#222d28',
    bg: PLUM,
    extra: 'none',
  },
  {
    name: 'Bob',
    skin: '#d39a6f',
    hair: 'bob',
    hairColor: '#3a2418',
    shirt: '#e5b85c',
    bg: TEAL,
    extra: 'glasses',
  },
  {
    name: 'Sport',
    skin: '#7a4c30',
    hair: 'ponytail',
    hairColor: '#120e0c',
    shirt: '#83d6b0',
    bg: EMERALD,
    extra: 'earrings',
  },
  {
    name: 'Silver',
    skin: '#c99272',
    hair: 'sidepart',
    hairColor: '#c9c4bb',
    shirt: '#4a3346',
    bg: CHARCOAL,
    extra: 'beard',
  },
  {
    name: 'Rose',
    skin: '#e8b996',
    hair: 'long',
    hairColor: '#7b3b26',
    shirt: '#123d2e',
    bg: PLUM,
    extra: 'none',
  },
  {
    name: 'Ace',
    skin: '#9a6440',
    hair: 'short',
    hairColor: '#0f0c0a',
    shirt: '#f5f0e6',
    bg: SAGE,
    extra: 'glasses',
  },
];
