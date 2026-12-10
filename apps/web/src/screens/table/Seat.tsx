import type { BotLevel, PublicPlayer } from '@least-count/engine';
import type { ShownReaction } from '../../net/useOnline';
import {
  AlertIcon,
  AnimatedNumber,
  BotIcon,
  Card,
  ClockIcon,
  ThinkingDots,
  TimerRing,
} from '../../ui';
import { ReactionBubble } from './Reactions';

export interface SeatProps {
  player: PublicPlayer;
  level: BotLevel | undefined;
  isTurn: boolean;
  isDealer: boolean;
  /** Seconds left on the turn timer, when it's on and it's this player's turn. */
  secondsLeft: number | null;
  eliminationScore: number;
  fourColor: boolean;
  isWild: (card: PublicPlayer['knownCards'][number]) => boolean;
  /** Online only: the player's connection dropped, or a bot is playing for them. */
  note?: 'offline' | 'standIn' | null | undefined;
  /** The turn timer as a fraction (1 → 0), for the ring round the avatar. */
  timerFraction?: number | null | undefined;
  /** Width classes; the mobile row sizes seats to fit, the oval uses a fixed width. */
  className?: string;
  /** Online only: an emoji reaction popping over the seat. */
  reaction?: ShownReaction | undefined;
  /** One short row (avatar, name, cards, score), for the side columns of a phone held sideways. */
  compact?: boolean;
}

const LEVEL_SHORT: Record<BotLevel, string> = { easy: 'Easy', medium: 'Med', hard: 'Hard' };

/** An opponent around the table: who they are, their cards, score and turn state. */
export function Seat({
  player,
  level,
  isTurn,
  isDealer,
  secondsLeft,
  eliminationScore,
  fourColor,
  isWild,
  note = null,
  timerFraction = null,
  className = 'w-[6.5rem] sm:w-32',
  reaction,
  compact = false,
}: SeatProps) {
  const out = player.status === 'eliminated';
  const danger = !out && player.score >= eliminationScore * 0.8;
  const label = `${player.name}${isTurn ? ', playing now' : ''}${out ? ', out' : ''}${note === 'offline' ? ', offline' : note === 'standIn' ? ', a bot is playing for them' : ''}: ${player.cardCount} cards, ${player.score} points`;

  if (compact) {
    return (
      <div
        data-deal-target={player.id}
        aria-label={label}
        className={`relative flex items-center gap-1.5 rounded-xl border bg-panel/90 px-1.5 py-1 transition-[box-shadow,border-color,opacity] duration-200 ease-out ${className} ${
          isTurn ? 'border-primary shadow-glow-primary' : 'border-panel-border'
        } ${out ? 'opacity-55' : ''}`}
      >
        <span aria-hidden className="relative grid size-6 shrink-0 place-items-center">
          <span
            className={`grid size-6 place-items-center rounded-full font-display text-xs font-extrabold ${
              isTurn ? 'bg-primary text-on-primary' : 'bg-panel-raised text-text'
            }`}
          >
            {player.name[0]?.toUpperCase()}
          </span>
          {isTurn && timerFraction !== null && (
            <TimerRing
              fraction={timerFraction}
              urgent={secondsLeft !== null && secondsLeft <= 5}
              className="absolute -inset-1 size-8"
            />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="flex items-center gap-1 text-xs font-semibold">
            <span className="truncate">{player.name}</span>
            {isDealer && (
              <span title="Dealer" className="shrink-0 text-[9px] font-bold text-text-muted">
                (D)
              </span>
            )}
          </span>
          <span className="numeric flex items-center gap-1 text-[11px] text-text-muted">
            {out ? (
              <span className="flex items-center gap-0.5 font-bold text-danger">
                <AlertIcon /> Out
              </span>
            ) : note ? (
              <span
                className={`flex items-center gap-0.5 font-semibold ${note === 'offline' ? 'text-danger' : ''}`}
              >
                {note === 'offline' ? <AlertIcon /> : <BotIcon />}
                {note === 'offline' ? 'Offline' : 'Bot'}
              </span>
            ) : isTurn ? (
              <ThinkingDots className="text-primary" />
            ) : (
              <span>×{player.cardCount}</span>
            )}
            <span
              className={`ml-auto ${danger ? 'font-bold text-danger' : 'font-semibold text-text'}`}
            >
              {danger && <AlertIcon className="mr-0.5 inline" />}
              <AnimatedNumber value={player.score} />
            </span>
          </span>
        </span>
        <ReactionBubble reaction={reaction} className="-top-4" />
      </div>
    );
  }

  return (
    <div
      data-deal-target={player.id}
      aria-label={label}
      className={`relative flex flex-col items-center gap-1 rounded-2xl border bg-panel/90 px-2 py-2 transition-[box-shadow,border-color,scale,opacity] duration-200 ease-out ${className} ${
        isTurn ? 'scale-[1.04] border-primary shadow-glow-primary' : 'border-panel-border'
      } ${out ? 'opacity-55' : ''}`}
    >
      <div className="flex w-full items-center gap-1.5">
        <span aria-hidden className="relative grid size-7 shrink-0 place-items-center">
          <span
            className={`grid size-7 place-items-center rounded-full font-display text-sm font-extrabold transition-colors duration-200 ${
              isTurn ? 'bg-primary text-on-primary' : 'bg-panel-raised text-text'
            }`}
          >
            {player.name[0]?.toUpperCase()}
          </span>
          {isTurn && timerFraction !== null && (
            <TimerRing
              fraction={timerFraction}
              urgent={secondsLeft !== null && secondsLeft <= 5}
              className="absolute -inset-1 size-9"
            />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
          {/* Names wrap to a second line before they're cut off. */}
          <span className="line-clamp-2 text-sm font-semibold break-words">{player.name}</span>
          {isTurn && <ThinkingDots className="mt-0.5 text-primary" />}
        </span>
        {/* On phones the badge sits in the seat's corner, so the name keeps the width. */}
        {isDealer && (
          <span
            title="Dealer"
            className="grid size-5 shrink-0 place-items-center rounded-full border border-text-muted bg-panel text-[10px] font-bold text-text-muted max-sm:absolute max-sm:top-1 max-sm:right-1 max-sm:size-4 max-sm:text-[9px]"
          >
            D
          </span>
        )}
      </div>

      <div className="numeric flex w-full items-center justify-between text-xs text-text-muted">
        {level && (
          <span className="flex items-center gap-0.5">
            <BotIcon />
            {LEVEL_SHORT[level]}
          </span>
        )}
        <span className={danger ? 'font-bold text-danger' : 'font-semibold text-text'}>
          {danger && <AlertIcon className="mr-0.5 inline" />}
          <AnimatedNumber value={player.score} />
        </span>
      </div>

      {note && (
        <span
          className={`flex items-center gap-1 text-xs font-semibold ${note === 'offline' ? 'text-danger' : 'text-text-muted'}`}
        >
          {note === 'offline' ? <AlertIcon /> : <BotIcon />}
          {note === 'offline' ? 'Offline' : 'Bot playing'}
        </span>
      )}

      {out ? (
        <span className="flex min-h-9 items-center gap-1 text-xs font-bold text-danger">
          <AlertIcon /> Out
        </span>
      ) : (
        <div className="flex min-h-9 items-center gap-1">
          <span className="relative h-9 w-6">
            <Card faceDown size="fluid" className="absolute w-6" />
          </span>
          <span className="numeric text-sm font-semibold">×{player.cardCount}</span>
          {player.knownCards.slice(0, 2).map((card) => (
            <Card
              key={card.id}
              card={card}
              size="fluid"
              className="w-6"
              wild={isWild(card)}
              fourColor={fourColor}
            />
          ))}
        </div>
      )}

      <ReactionBubble reaction={reaction} className="-top-6" />

      {isTurn && secondsLeft !== null && (
        <span
          className={`numeric absolute -top-2.5 -right-2 flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-bold ${
            secondsLeft <= 5 ? 'bg-danger text-on-danger' : 'bg-primary text-on-primary'
          }`}
        >
          <ClockIcon />
          {secondsLeft}
        </span>
      )}
    </div>
  );
}
