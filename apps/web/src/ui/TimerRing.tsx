export interface TimerRingProps {
  /** How much time is left, 1 (full) to 0 (out). */
  fraction: number;
  /** The last few seconds: the ring turns to the danger color. */
  urgent: boolean;
  className?: string;
}

const R = 16;
const CIRCUMFERENCE = 2 * Math.PI * R;

/**
 * A ring that empties as a turn timer runs down. Linear, because it's a clock. Purely visual:
 * always show the seconds next to it, so color is never the only signal.
 */
export function TimerRing({ fraction, urgent, className = '' }: TimerRingProps) {
  return (
    <svg viewBox="0 0 36 36" aria-hidden className={`-rotate-90 ${className}`}>
      <circle
        cx="18"
        cy="18"
        r={R}
        fill="none"
        stroke="var(--color-panel-border)"
        strokeWidth="3"
      />
      <circle
        cx="18"
        cy="18"
        r={R}
        fill="none"
        stroke={urgent ? 'var(--color-danger)' : 'var(--color-primary)'}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={CIRCUMFERENCE}
        strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
        style={{ transition: 'stroke-dashoffset 250ms linear, stroke 200ms ease' }}
      />
    </svg>
  );
}
