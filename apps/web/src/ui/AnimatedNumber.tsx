import { useEffect } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { EASE_OUT } from './motion';

export interface AnimatedNumberProps {
  value: number;
  /** Count up from here on first render (e.g. the score before this round). */
  from?: number;
  /** Seconds before counting starts. */
  delay?: number;
  className?: string;
}

/**
 * A number that counts to its new value instead of jumping, so a change registers.
 * Tabular digits keep the width steady while it counts.
 */
export function AnimatedNumber({ value, from, delay = 0, className = '' }: AnimatedNumberProps) {
  const reduce = useReducedMotion();
  const current = useMotionValue(from ?? value);
  const shown = useTransform(current, (v) => Math.round(v));

  useEffect(() => {
    if (reduce) {
      current.set(value);
      return;
    }
    const controls = animate(current, value, { duration: 0.45, ease: EASE_OUT, delay });
    return () => controls.stop();
  }, [value, reduce, current, delay]);

  return <motion.span className={`numeric ${className}`}>{shown}</motion.span>;
}
