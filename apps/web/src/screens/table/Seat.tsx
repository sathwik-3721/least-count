import type { BotLevel, PublicPlayer } from '@least-count/engine';
import { AlertIcon, BotIcon, Card, ClockIcon } from '../../ui';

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
}: SeatProps) {
  const out = player.status === 'eliminated';
  const danger = !out && player.score >= eliminationScore * 0.8;

  return (
    <div
      aria-label={`${player.name}${isTurn ? ', playing now' : ''}${out ? ', out' : ''}${note === 'offline' ? ', offline' : note === 'standIn' ? ', a bot is playing for them' : ''}: ${player.cardCount} cards, ${player.score} points`}
      className={`relative flex w-[6.5rem] flex-col items-center gap-1 rounded-2xl border bg-panel/90 px-2 py-2 transition-shadow duration-300 sm:w-32 ${
        isTurn ? 'border-primary shadow-glow-primary' : 'border-panel-border'
      } ${out ? 'opacity-55' : ''}`}
    >
      <div className="flex w-full items-center gap-1.5">
        <span
          aria-hidden
          className={`grid size-7 shrink-0 place-items-center rounded-full font-display text-sm font-extrabold ${
            isTurn ? 'bg-primary text-on-primary' : 'bg-panel-raised text-text'
          }`}
        >
          {player.name[0]?.toUpperCase()}
        </span>
        <span className="min-w-0 flex-1 truncate text-left text-sm font-semibold">
          {player.name}
        </span>
        {isDealer && (
          <span
            title="Dealer"
            className="grid size-5 shrink-0 place-items-center rounded-full border border-text-muted text-[10px] font-bold text-text-muted"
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
          {player.score}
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
