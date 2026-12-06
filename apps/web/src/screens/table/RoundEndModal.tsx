import { cardLabel, isWild, type PlayerView } from '@least-count/engine';
import { NEXT_ROUND_SECONDS } from '@least-count/protocol';
import { secondsLeft, useNow } from '../../game/useNow';
import { playerById } from '../../game/view';
import { AlertIcon, Button, Card, CheckIcon, Modal, Pill, StarIcon } from '../../ui';

export interface RoundEndModalProps {
  view: PlayerView;
  fourColor: boolean;
  /** When the round ended, for the countdown. */
  endedAt: number;
  countdownRunning: boolean;
  /** Deals now. Leave out when only someone else (the online host) may do it. */
  onNextRound?: (() => void) | undefined;
  onReenter: () => void;
  onSeeResults: () => void;
}

/** Opens on Show: every hand revealed, round points, penalties and new totals. */
export function RoundEndModal({
  view,
  fourColor,
  endedAt,
  countdownRunning,
  onNextRound,
  onReenter,
  onSeeResults,
}: RoundEndModalProps) {
  const result = view.lastRoundResult;
  const now = useNow(countdownRunning);
  if (!result) return null;

  const matchOver = view.phase === 'MATCH_END';
  const caller = playerById(view, result.callerId);
  const callerName = result.callerId === view.you ? 'You' : caller?.name;
  const good = result.outcome === 'good';
  const reentryScore = Math.max(
    ...view.players.filter((p) => p.status === 'active').map((p) => p.score),
  );
  const seconds = secondsLeft(endedAt, NEXT_ROUND_SECONDS, now);
  const countdown = (
    <p className="numeric flex min-h-12 items-center text-sm text-text-muted">
      Next round in {seconds}s
    </p>
  );

  return (
    <Modal
      open
      title={
        <span className="flex flex-wrap items-center gap-2">
          Round {result.roundNumber}
          {good ? (
            <Pill tone="valid" icon={<CheckIcon />}>
              Good Show
            </Pill>
          ) : (
            <Pill tone="danger" icon={<AlertIcon />}>
              Bad Show
            </Pill>
          )}
        </span>
      }
      actions={
        matchOver ? (
          <Button variant="primary" onClick={onSeeResults}>
            See final results
          </Button>
        ) : view.canReenter ? (
          <>
            {onNextRound ? (
              <Button variant="ghost" onClick={onNextRound}>
                Stay out
              </Button>
            ) : (
              countdown
            )}
            <Button variant="primary" onClick={onReenter}>
              Re-enter at {reentryScore}
            </Button>
          </>
        ) : onNextRound ? (
          <Button variant="primary" onClick={onNextRound}>
            Next round{countdownRunning && <span className="numeric"> · {seconds}</span>}
          </Button>
        ) : (
          countdown
        )
      }
    >
      <p className="mb-3 text-text-muted">
        {callerName} called Show.{' '}
        {good
          ? `Lowest hand: ${callerName === 'You' ? 'you score' : 'they score'} 0.`
          : `Someone tied or beat ${callerName === 'You' ? 'you' : 'them'}: penalty +${result.players.find((p) => p.playerId === result.callerId)?.points}.`}{' '}
        <span className="text-joker">
          <StarIcon className="inline" /> Open Joker {cardLabel(result.openJoker)}
        </span>
      </p>
      <ul className="flex max-h-[50dvh] flex-col gap-2 overflow-y-auto">
        {result.players.map((p) => {
          const player = playerById(view, p.playerId);
          const isCaller = p.playerId === result.callerId;
          return (
            <li
              key={p.playerId}
              className={`flex flex-col gap-2 rounded-xl border p-2 ${
                isCaller ? 'border-primary' : 'border-panel-border'
              } bg-panel-raised`}
            >
              <div className="numeric flex items-center justify-between gap-2 text-sm">
                <span className="font-semibold">
                  {p.playerId === view.you ? 'You' : player?.name}
                  {isCaller && <span className="ml-1 text-xs text-primary">(called Show)</span>}
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-text-muted">hand {p.handTotal}</span>
                  {isCaller && !good ? (
                    <Pill tone="danger" icon={<AlertIcon />}>
                      +{p.points}
                    </Pill>
                  ) : (
                    <span className={p.points === 0 ? 'text-valid' : ''}>+{p.points}</span>
                  )}
                  <span className="w-10 text-right font-bold">{p.scoreAfter}</span>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {p.hand.length === 0 ? (
                  <span className="text-xs text-text-muted">No cards</span>
                ) : (
                  p.hand.map((card) => (
                    <Card
                      key={card.id}
                      card={card}
                      size="sm"
                      wild={isWild(card, result.openJoker, view.config.openJokerScope)}
                      fourColor={fourColor}
                    />
                  ))
                )}
                {p.eliminated && (
                  <Pill tone="danger" icon={<AlertIcon />} className="ml-auto">
                    Out
                  </Pill>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
