import { useId } from 'react';
import type { CardBackStyle } from './cardBackStyle';

const LINE = 'var(--color-back-line)';
const FILL: Record<CardBackStyle, string> = {
  emerald: 'var(--color-back-emerald)',
  midnight: 'var(--color-back-midnight)',
  burgundy: 'var(--color-back-burgundy)',
};

/**
 * A card back in the 100×140 card box. All three share the frame (white border, gold rule) and
 * the LC diamond in the middle; only the cloth color and the pattern differ.
 */
export function CardBack({ style }: { style: CardBackStyle }) {
  // useId gives each card its own pattern id; strip characters that break url(#…).
  const id = `back-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const fill = FILL[style];
  return (
    <>
      <defs>
        <pattern id={id} {...PATTERN[style]} patternUnits="userSpaceOnUse">
          <PatternTile style={style} />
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
      <rect x="6" y="6" width="88" height="128" rx="5" fill={fill} />
      <rect x="6" y="6" width="88" height="128" rx="5" fill={`url(#${id})`} />
      <rect
        x="11"
        y="11"
        width="78"
        height="118"
        rx="3"
        fill="none"
        stroke={LINE}
        strokeWidth="1.2"
        opacity="0.85"
      />
      {style === 'burgundy' && (
        <>
          <rect
            x="14.5"
            y="14.5"
            width="71"
            height="111"
            rx="2"
            fill="none"
            stroke={LINE}
            strokeWidth="0.6"
            opacity="0.7"
          />
          {/* Corner flourishes: one leaf, mirrored into each corner. */}
          {[
            '',
            'scale(-1 1) translate(-100 0)',
            'scale(1 -1) translate(0 -140)',
            'rotate(180 50 70)',
          ].map((t) => (
            <path
              key={t}
              transform={t}
              d="M18 18q8 0 10 8M18 18q0 8 8 10"
              fill="none"
              stroke={LINE}
              strokeWidth="0.9"
            />
          ))}
        </>
      )}
      <g transform="translate(50 70)">
        {style === 'midnight' && (
          <circle r="22" fill="none" stroke={LINE} strokeWidth="0.8" opacity="0.7" />
        )}
        <path d="M0-16 13 0 0 16-13 0z" fill={fill} stroke={LINE} strokeWidth="1.5" />
        <text
          y="4"
          textAnchor="middle"
          className="font-card"
          fontWeight={700}
          fontSize="11"
          fill={LINE}
        >
          LC
        </text>
      </g>
    </>
  );
}

const PATTERN: Record<CardBackStyle, { width: number; height: number; patternTransform?: string }> =
  {
    emerald: { width: 8, height: 8, patternTransform: 'rotate(45)' },
    midnight: { width: 14, height: 14 },
    burgundy: { width: 6, height: 6 },
  };

function PatternTile({ style }: { style: CardBackStyle }) {
  switch (style) {
    // A fine diamond lattice.
    case 'emerald':
      return <path d="M0 4h8M4 0v8" stroke={LINE} strokeWidth="0.6" opacity="0.4" />;
    // Small rosettes: a four-petal flower on a grid.
    case 'midnight':
      return (
        <g fill="none" stroke={LINE} strokeWidth="0.6" opacity="0.45">
          <circle cx="7" cy="7" r="3" />
          <path d="M7 1v12M1 7h12" />
        </g>
      );
    // Barely-there dots, so the border does the talking.
    case 'burgundy':
      return <circle cx="3" cy="3" r="0.6" fill={LINE} opacity="0.4" />;
  }
}
