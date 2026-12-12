/** The match-end trophy: a gold cup with a star, drawn in SVG. Decorative (aria-hidden). */
export function Trophy({ className = 'w-20' }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" aria-hidden className={className}>
      {/* Handles */}
      <path
        d="M22 18H12c0 14 6 20 14 21M58 18h10c0 14-6 20-14 21"
        fill="none"
        stroke="var(--color-gold)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      {/* Cup, with a darker right half for depth */}
      <path d="M20 10h40v12c0 15-9 24-20 24S20 37 20 22z" fill="var(--color-gold)" />
      <path d="M40 10h20v12c0 15-9 24-20 24z" fill="#000" opacity="0.14" />
      <path
        d="M25 14v8c0 6 2 11 6 15"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.45"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Stem and base */}
      <path d="M36 46h8l2 12H34z" fill="var(--color-gold)" />
      <rect x="26" y="58" width="28" height="7" rx="2" fill="var(--color-gold)" />
      <rect x="22" y="65" width="36" height="6" rx="2" fill="var(--color-gold)" />
      <rect x="22" y="65" width="36" height="6" rx="2" fill="#000" opacity="0.2" />
      {/* Star on the cup */}
      <path
        transform="translate(32 17) scale(0.67)"
        d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2-6.2 3.2L7 14.2 2 9.3l6.9-1z"
        fill="var(--color-on-primary)"
        opacity="0.75"
      />
    </svg>
  );
}
