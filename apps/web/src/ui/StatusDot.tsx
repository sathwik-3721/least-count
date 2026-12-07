export type StatusDotTone = 'ok' | 'pending' | 'down';

export interface StatusDotProps {
  tone: StatusDotTone;
  /** Always shown next to the dot: the color never carries the meaning alone. */
  label: string;
  className?: string;
}

const DOT: Record<StatusDotTone, string> = {
  ok: 'bg-valid',
  pending: 'bg-primary animate-ring-breathe',
  down: 'bg-danger',
};

/** A small live status light with its label, e.g. "Server ready". */
export function StatusDot({ tone, label, className = '' }: StatusDotProps) {
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-2 font-mono text-xs text-text-muted ${className}`}
    >
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${DOT[tone]}`} />
      {label}
    </span>
  );
}
