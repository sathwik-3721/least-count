import { motion, useReducedMotion } from 'motion/react';
import type { Suit } from '@least-count/engine';
import { SuitShape } from './suits';

const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
const FILLS = [
  'var(--color-primary)',
  'var(--color-joker)',
  'var(--color-valid)',
  'var(--color-card-face)',
];
const PIECES = 28;

/** A fixed pseudo-random value per piece and salt, so the burst renders the same every time. */
function spread(i: number, salt: number) {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * A one-off burst of little suit shapes, for winning a match. Decorative only: hidden from
 * screen readers, and skipped entirely when the OS asks for reduced motion.
 */
export function Confetti() {
  const reduce = useReducedMotion();
  if (reduce) return null;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {Array.from({ length: PIECES }, (_, i) => {
        const angle = spread(i, 1) * Math.PI - Math.PI; // upward half-circle
        const distance = 180 + spread(i, 2) * 260;
        const x = Math.cos(angle) * distance;
        const peak = Math.sin(angle) * distance;
        const size = 12 + spread(i, 3) * 14;
        return (
          <motion.svg
            key={i}
            viewBox="0 0 100 100"
            width={size}
            height={size}
            className="absolute top-[38%] left-1/2"
            fill={FILLS[i % FILLS.length]}
            initial={{ x: 0, y: 0, rotate: 0, opacity: 1, scale: 0.6 }}
            animate={{
              x: [0, x * 0.8, x],
              y: [0, peak, peak + 520],
              rotate: (spread(i, 4) - 0.5) * 720,
              opacity: [1, 1, 0],
              scale: 1,
            }}
            transition={{
              duration: 1.6 + spread(i, 5) * 0.6,
              ease: 'easeOut',
              delay: spread(i, 6) * 0.12,
            }}
          >
            <SuitShape suit={SUITS[i % SUITS.length]!} />
          </motion.svg>
        );
      })}
    </div>
  );
}
