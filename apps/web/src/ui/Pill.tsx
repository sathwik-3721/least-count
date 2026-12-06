import type { ReactNode } from 'react';

export type PillTone = 'neutral' | 'primary' | 'valid' | 'danger' | 'joker';

export interface PillProps {
  tone?: PillTone;
  /** Pair every non-neutral tone with an icon, so the state doesn't rely on color alone. */
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}

const TONES: Record<PillTone, string> = {
  neutral: 'bg-panel-raised text-text border-panel-border',
  primary: 'bg-primary text-on-primary border-primary',
  valid: 'bg-transparent text-valid border-valid',
  danger: 'bg-danger text-on-danger border-danger',
  joker: 'bg-joker text-on-joker border-joker',
};

/** A small label: turn marker, penalty, Open Joker, bot level, score delta. */
export function Pill({ tone = 'neutral', icon, className = '', children }: PillProps) {
  return (
    <span
      className={`numeric inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap ${TONES[tone]} ${className}`}
    >
      {icon}
      {children}
    </span>
  );
}
