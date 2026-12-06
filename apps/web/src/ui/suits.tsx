import type { Suit } from '@least-count/engine';

/**
 * Suit shapes drawn as SVG paths in a 100×100 box. Paths rather than ♠♥♦♣ text, because some
 * platforms (notably iOS) render those characters as colored emoji.
 */
export function SuitShape({ suit }: { suit: Suit }) {
  switch (suit) {
    case 'H':
      return (
        <path d="M50 92C22 70 4 52 4 31 4 15 16 5 30 5c9 0 16 5 20 13C54 10 61 5 70 5c14 0 26 10 26 26 0 21-18 39-46 61z" />
      );
    case 'D':
      return <path d="M50 2 88 50 50 98 12 50z" />;
    case 'S':
      return (
        <path d="M50 4C78 28 96 44 96 62c0 14-11 23-23 23-9 0-16-5-19-11 1 10 5 18 12 23H34c7-5 11-13 12-23-3 6-10 11-19 11C15 85 4 76 4 62 4 44 22 28 50 4z" />
      );
    case 'C':
      return (
        <g>
          <circle cx="50" cy="27" r="21" />
          <circle cx="26" cy="60" r="21" />
          <circle cx="74" cy="60" r="21" />
          <circle cx="50" cy="52" r="12" />
          <path d="M46 55c0 20-4 32-13 42h34c-9-10-13-22-13-42z" />
        </g>
      );
  }
}
