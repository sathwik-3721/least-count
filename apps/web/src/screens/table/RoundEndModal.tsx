import { motion } from 'motion/react';
import { cardLabel, isWild, type PlayerId, type PlayerView } from '@least-count/engine';
import { NEXT_ROUND_SECONDS } from '@least-count/protocol';
import { secondsLeft, useNow } from '../../game/useNow';
import { badShowText, playerById } from '../../game/view';
import {
  AlertIcon,
  AnimatedNumber,
  Button,
  Card,
  CheckIcon,
  EASE_OUT,
  fractionLeft,
  Modal,
  Pill,
  StarIcon,
} from '../../ui';

/** Online: who has tapped Ready, and the names of those the deal is waiting for. */
export interface RoundReady {
  readonly ids: readonly PlayerId[];
  readonly waitingFor: readonly string[];
}

export interface RoundEndModalProps {
  view: PlayerView;
  fourColor: boolean;
  /** When the round ended, for the countdown. */
  endedAt: number;
  countdownRunning: boolean;
  /** Solo: deals now. Online: you're ready, and it deals once everyone is. */
  onNextRound: () => void;
  /** Online only. Leave out and the button deals straight away. */
  ready?: RoundReady | undefined;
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
  ready,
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
  const left = fractionLeft(endedAt, NEXT_ROUND_SECONDS, now);
  const youAreReady = ready?.ids.includes(view.you) ?? false;
  // The seconds stay out of the live region, or they'd be read out every time they change.
  const waiting = ready && youAreReady && (
    <p className="numeric flex min-h-12 items-center gap-1 text-sm text-text-muted">
      <span role="status">
        {ready.waitingFor.length > 0
          ? `Waiting for ${new Intl.ListFormat('en').format(ready.waitingFor)}…`
          : 'Dealing…'}
      </span>
      <span>{seconds}s</span>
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
            {waiting || (
              <Button variant="ghost" onClick={onNextRound}>
                Stay out
              </Button>
            )}
            <Button variant="primary" onClick={onReenter}>
              Re-enter at {reentryScore}
            </Button>
          </>
        ) : (
          waiting || (
            <Button variant="primary" onClick={onNextRound}>
              {ready ? 'Ready' : 'Next round'}
              {countdownRunning && <span className="numeric"> · {seconds}</span>}
            </Button>
          )
        )
      }
    >
      <p className="mb-3 text-text-muted">
        {callerName} called Show.{' '}
        {good
          ? `Lowest hand: ${callerName === 'You' ? 'you score' : 'they score'} 0.`
          : badShowText(view, result)}{' '}
        <span className="text-joker">
          <StarIcon className="inline" /> Open Joker {cardLabel(result.openJoker)}
        </span>
      </p>
      {/* Sideways on a phone the dialog itself scrolls, rather than a short list inside it. */}
      <ul className="flex max-h-[50dvh] flex-col gap-2 overflow-y-auto landscape-short:max-h-none">
        {result.players.map((p) => {
          const player = playerById(view, p.playerId);
          const isCaller = p.playerId === result.callerId;
          const i = result.players.indexOf(p);
          return (
            <motion.li
              key={p.playerId}
              initial={{ opacity: 0, y: 8 }}
              animate={
                isCaller && !good
                  ? { opacity: 1, y: 0, x: [0, -5, 5, -3, 3, 0] }
                  : { opacity: 1, y: 0 }
              }
              transition={{
                delay: 0.05 + i * 0.05,
                duration: 0.25,
                ease: EASE_OUT,
                x: { delay: 0.35, duration: 0.35 },
              }}
              className={`relative flex shrink-0 flex-col gap-2 overflow-hidden rounded-xl border p-2 ${
                isCaller ? (good ? 'border-valid' : 'border-danger') : 'border-panel-border'
              } bg-panel-raised`}
            >
              {isCaller && good && (
                // A single gold sweep across the caller's row: a Good Show.
                <motion.span
                  aria-hidden
                  initial={{ x: '-100%' }}
                  animate={{ x: '100%' }}
                  transition={{ delay: 0.3, duration: 0.9, ease: [0.77, 0, 0.175, 1] }}
                  className="pointer-events-none absolute inset-0 bg-linear-to-r from-transparent via-primary/25 to-transparent"
                />
              )}
              <div className="numeric flex items-center justify-between gap-2 text-sm">
                <span className="font-semibold">
                  {p.playerId === view.you ? 'You' : player?.name}
                  {isCaller && <span className="ml-1 text-xs text-primary">(called Show)</span>}
                  {ready?.ids.includes(p.playerId) && (
                    <span className="ml-1.5 inline-flex items-center gap-0.5 text-xs text-valid">
                      <CheckIcon /> Ready
                    </span>
                  )}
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
                  <AnimatedNumber
                    value={p.scoreAfter}
                    from={p.scoreAfter - p.points}
                    delay={0.3 + i * 0.05}
                    className="w-10 text-right font-bold"
                  />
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
            </motion.li>
          );
        })}
      </ul>
      {countdownRunning && !matchOver && (
        // The next-round countdown as a bar that empties. Linear: it's a clock.
        <div aria-hidden className="mt-3 h-1 overflow-hidden rounded-full bg-bg">
          <div
            className="h-full origin-left rounded-full bg-primary"
            style={{ transform: `scaleX(${left})`, transition: 'transform 250ms linear' }}
          />
        </div>
      )}
    </Modal>
  );
}
