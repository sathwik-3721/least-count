/** A small, quick spinner: a fast spin makes waiting feel shorter. */
export function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block size-4 shrink-0 animate-spin-fast rounded-full border-2 border-text-muted border-t-transparent ${className}`}
    />
  );
}

/** Three dots that take turns lighting up: this player is thinking. */
export function ThinkingDots({ className = '' }: { className?: string }) {
  return (
    <span aria-hidden className={`inline-flex items-center gap-0.5 ${className}`}>
      {[0, 160, 320].map((delay) => (
        <span
          key={delay}
          className="size-1 animate-thinking rounded-full bg-current"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}
