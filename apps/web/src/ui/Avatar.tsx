import { useId } from 'react';
import { AVATAR_COUNT } from '@least-count/protocol';
import { BotIcon } from './icons';
import { AVATARS, type AvatarLook } from './avatars';

export interface AvatarProps {
  /** Which of the AVATAR_COUNT looks to draw. Out-of-range values wrap. */
  index: number;
  /** Size classes, e.g. `size-8`. */
  className?: string;
  /** Their turn: a gold ring. */
  active?: boolean;
  /** Adds a small robot badge, so a bot is never told apart by color alone. */
  bot?: boolean;
  /** Read out by screen readers; leave out when the name is already next to it. */
  label?: string;
}

const INK = '#1c1c1e';

/** A player's illustrated avatar: one drawing, varied by the look in AVATARS. */
export function Avatar({
  index,
  className = 'size-8',
  active = false,
  bot = false,
  label,
}: AvatarProps) {
  const look = AVATARS[((index % AVATAR_COUNT) + AVATAR_COUNT) % AVATAR_COUNT]!;
  return (
    <span
      className={`relative inline-block shrink-0 rounded-full transition-shadow duration-200 ease-out ${
        active ? 'shadow-[0_0_0_2px_var(--color-gold),0_0_10px_rgb(229_184_92_/_0.45)]' : ''
      } ${className}`}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <AvatarArt look={look} />
      {bot && (
        <span className="absolute -right-0.5 -bottom-0.5 grid size-[45%] min-h-3.5 min-w-3.5 place-items-center rounded-full border border-panel-border bg-panel text-[0.6rem] text-text-muted">
          <BotIcon title="Bot" />
        </span>
      )}
    </span>
  );
}

function AvatarArt({ look }: { look: AvatarLook }) {
  const clip = `av-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const { skin, hair, hairColor, shirt, bg, extra } = look;
  return (
    <svg viewBox="0 0 64 64" className="block size-full">
      <defs>
        <clipPath id={clip}>
          <circle cx="32" cy="32" r="32" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width="64" height="64" fill={bg} />
        {/* A soft light from the top left, the same on every avatar. */}
        <circle cx="20" cy="14" r="30" fill="#ffffff" opacity="0.06" />
        <HairBack hair={hair} color={hairColor} />
        <path d="M8 66C8 50 19 45 32 45s24 5 24 21z" fill={shirt} />
        <path d="M26 45l6 7 6-7" fill="none" stroke="#000" strokeOpacity="0.25" strokeWidth="1.5" />
        <rect x="27.5" y="36" width="9" height="10" rx="3" fill={skin} />
        <rect x="27.5" y="36" width="9" height="4" fill="#000" opacity="0.12" />
        <ellipse cx="32" cy="28" rx="11" ry="12.5" fill={skin} />
        <circle cx="21.3" cy="29" r="2" fill={skin} />
        <circle cx="42.7" cy="29" r="2" fill={skin} />
        <HairFront hair={hair} color={hairColor} />
        <circle cx="27.8" cy="29.5" r="1.4" fill={INK} />
        <circle cx="36.2" cy="29.5" r="1.4" fill={INK} />
        <path
          d="M29 34.5q3 2.4 6 0"
          fill="none"
          stroke={INK}
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <Extra extra={extra} hairColor={hairColor} />
      </g>
    </svg>
  );
}

function HairBack({ hair, color }: { hair: AvatarLook['hair']; color: string }) {
  switch (hair) {
    case 'long':
      return <path d="M19 28c0-17 26-17 26 0l2 20H17z" fill={color} />;
    case 'bob':
      return <path d="M19.5 27c0-15 25-15 25 0v13h-25z" fill={color} />;
    case 'ponytail':
      return <path d="M42 22c8 4 9 14 5 22-2-6-4-10-7-13z" fill={color} />;
    case 'bun':
      return <circle cx="32" cy="12.5" r="5.5" fill={color} />;
    default:
      return null;
  }
}

function HairFront({ hair, color }: { hair: AvatarLook['hair']; color: string }) {
  switch (hair) {
    case 'short':
      return <path d="M20.5 27c0-14 23-14 23 0-3-6-20-6-23 0z" fill={color} />;
    case 'sidepart':
      return <path d="M20.5 28c-1-15 24-17 23-1-4-6-12-8-23 1z" fill={color} />;
    case 'curly':
      return (
        <g fill={color}>
          {[
            [22, 22],
            [26, 18],
            [32, 16.5],
            [38, 18],
            [42, 22],
            [21, 27],
            [43, 27],
          ].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="4.6" />
          ))}
        </g>
      );
    case 'long':
    case 'bob':
      return <path d="M20.5 27c0-14 23-14 23 0-6-4-10-9-12-9-2 4-6 7-11 9z" fill={color} />;
    case 'ponytail':
    case 'bun':
      return <path d="M20.5 27c0-14 23-14 23 0-4-5-19-5-23 0z" fill={color} />;
    case 'spiky':
      return (
        <path d="M20.5 26l1-8 4 3 2-6 4 4 3-5 2 5 4-3 1 6 1.5 4c-6-4-17-4-23 0z" fill={color} />
      );
    case 'shaved':
      return <path d="M20.5 26c0-12 23-12 23 0-6-3-17-3-23 0z" fill={color} opacity="0.55" />;
  }
}

function Extra({ extra, hairColor }: { extra: AvatarLook['extra']; hairColor: string }) {
  switch (extra) {
    case 'glasses':
      return (
        <g fill="none" stroke={INK} strokeWidth="1.2">
          <circle cx="27.8" cy="29.5" r="3.6" />
          <circle cx="36.2" cy="29.5" r="3.6" />
          <path d="M31.4 29.5h1.2" />
        </g>
      );
    case 'beard':
      return (
        <path
          d="M21.5 30c0 9 4 11 10.5 11s10.5-2 10.5-11c-2 4-4 4-6 3.5-2 3-7 3-9 0-2 .5-4 .5-6-3.5z"
          fill={hairColor}
        />
      );
    case 'bindi':
      return <circle cx="32" cy="23.5" r="1.1" fill="#c62828" />;
    case 'earrings':
      return (
        <g fill="#e5b85c">
          <circle cx="21.3" cy="32.5" r="1.3" />
          <circle cx="42.7" cy="32.5" r="1.3" />
        </g>
      );
    case 'none':
      return null;
  }
}
