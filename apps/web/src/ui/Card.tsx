import { useId, type ReactNode } from 'react';
import { rankLabel, type Card as CardData, type Rank } from '@least-count/engine';
import { cardAccessibleName, suitFill } from './cardText';
import { SuitShape } from './suits';

/** `fluid` sets no width, so the caller's className can (e.g. responsive widths). */
export type CardSize = 'xs' | 'sm' | 'md' | 'lg' | 'fluid';

export interface CardProps {
  /** The card to show. Leave it out (or set `faceDown`) to show the back. */
  card?: CardData | undefined;
  faceDown?: boolean;
  /** Worth 0 this round (the Open Joker's rank). Adds a lavender glow and the joker badge. */
  wild?: boolean;
  /** Raised with a mint outline, for multi-select in the hand. */
  selected?: boolean;
  /** Set false when the parent animates the raise itself (the hand does, with a spring). */
  lift?: boolean;
  /** Clubs green and diamonds blue (a per-player setting). */
  fourColor?: boolean;
  size?: CardSize;
  className?: string;
}

const SIZES: Record<CardSize, string> = {
  xs: 'w-8',
  sm: 'w-12',
  md: 'w-18',
  lg: 'w-24',
  fluid: '',
};

/**
 * A playing card drawn in SVG (100×140 units), so it stays sharp at any size. Purely visual:
 * wrap it in a button where it can be picked.
 */
export function Card({
  card,
  faceDown = false,
  wild = false,
  selected = false,
  lift = true,
  fourColor = false,
  size = 'md',
  className = '',
}: CardProps) {
  const showBack = faceDown || !card;
  const glow = selected
    ? 'shadow-glow-valid'
    : wild && !showBack
      ? 'shadow-glow-joker'
      : 'shadow-card';

  return (
    <svg
      viewBox="0 0 100 140"
      role="img"
      aria-label={cardAccessibleName(showBack ? undefined : card, wild)}
      className={`aspect-[5/7] h-auto shrink-0 rounded-[8%/5.7%] transition-[transform,box-shadow] duration-150 ease-out ${SIZES[size]} ${glow} ${selected && lift ? '-translate-y-3' : ''} ${className}`}
    >
      {showBack ? <CardBack /> : <CardFace card={card} wild={wild} fourColor={fourColor} />}
    </svg>
  );
}

function CardFace({
  card,
  wild,
  fourColor,
}: {
  card: CardData;
  wild: boolean;
  fourColor: boolean;
}) {
  return (
    <>
      <rect
        x="0.5"
        y="0.5"
        width="99"
        height="139"
        rx="8"
        fill="var(--color-card-face)"
        stroke="var(--color-card-edge)"
      />
      {card.kind === 'joker' ? (
        <JokerFace />
      ) : (
        <StandardFace rank={card.rank} fill={suitFill(card.suit, fourColor)}>
          <SuitShape suit={card.suit} />
        </StandardFace>
      )}
      {(wild || card.kind === 'joker') && <WildBadge />}
    </>
  );
}

function StandardFace({ rank, fill, children }: { rank: Rank; fill: string; children: ReactNode }) {
  const label = rankLabel(rank);
  const corner = (
    <g fill={fill}>
      <text
        x="14"
        y="25"
        textAnchor="middle"
        className="font-card"
        fontWeight={700}
        fontSize={label.length > 1 ? 19 : 23}
        letterSpacing={label.length > 1 ? -1.5 : 0}
      >
        {label}
      </text>
      <g transform="translate(6.5 30) scale(0.15)">{children}</g>
    </g>
  );

  return (
    <>
      {corner}
      <g transform="rotate(180 50 70)">{corner}</g>
      {rank >= 11 ? (
        <g fill={fill}>
          <rect
            x="25"
            y="28"
            width="50"
            height="84"
            rx="4"
            fill="none"
            stroke={fill}
            strokeWidth="1.5"
            opacity="0.6"
          />
          <text
            x="50"
            y="82"
            textAnchor="middle"
            className="font-card"
            fontWeight={700}
            fontSize="40"
          >
            {label}
          </text>
          <g transform="translate(43 88) scale(0.14)">{children}</g>
        </g>
      ) : (
        <g fill={fill} transform="translate(29 49) scale(0.42)">
          {children}
        </g>
      )}
    </>
  );
}

function JokerFace() {
  const ink = 'var(--color-joker-ink)';
  return (
    <g fill={ink}>
      {['', 'rotate(180 50 70)'].map((transform) => (
        <text
          key={transform}
          transform={transform}
          x="12"
          y="18"
          className="font-card"
          fontWeight={700}
          fontSize="11"
          writingMode="tb"
          letterSpacing="1"
        >
          JOKER
        </text>
      ))}
      <path
        transform="translate(26 42) scale(2)"
        d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2-6.2 3.2L7 14.2 2 9.3l6.9-1z"
        fill="var(--color-joker)"
        stroke={ink}
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </g>
  );
}

/** Top-right star badge: this card is worth 0. Shape plus color, never color alone. */
function WildBadge() {
  return (
    <g>
      <circle
        cx="86"
        cy="14"
        r="10"
        fill="var(--color-joker)"
        stroke="var(--color-joker-ink)"
        strokeWidth="1"
      />
      <path
        transform="translate(79 7) scale(0.58)"
        d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2-6.2 3.2L7 14.2 2 9.3l6.9-1z"
        fill="var(--color-on-joker)"
      />
    </g>
  );
}

function CardBack() {
  // useId gives each card its own pattern id; strip characters that break url(#…).
  const id = `back-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <>
      <defs>
        <pattern
          id={id}
          width="10"
          height="10"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <path
            d="M0 5h10M5 0v10"
            stroke="var(--color-card-back-line)"
            strokeWidth="0.8"
            opacity="0.35"
          />
        </pattern>
      </defs>
      <rect
        x="0.5"
        y="0.5"
        width="99"
        height="139"
        rx="8"
        fill="var(--color-card-face)"
        stroke="var(--color-card-edge)"
      />
      <rect x="6" y="6" width="88" height="128" rx="5" fill="var(--color-card-back)" />
      <rect x="6" y="6" width="88" height="128" rx="5" fill={`url(#${id})`} />
      <rect
        x="11"
        y="11"
        width="78"
        height="118"
        rx="3"
        fill="none"
        stroke="var(--color-card-back-line)"
        strokeWidth="1.2"
        opacity="0.8"
      />
      <g transform="translate(50 70)">
        <path
          d="M0-16 13 0 0 16-13 0z"
          fill="var(--color-card-back)"
          stroke="var(--color-card-back-line)"
          strokeWidth="1.5"
        />
        <text
          y="4"
          textAnchor="middle"
          className="font-card"
          fontWeight={700}
          fontSize="11"
          fill="var(--color-card-back-line)"
        >
          LC
        </text>
      </g>
    </>
  );
}
