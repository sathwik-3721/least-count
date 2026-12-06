import type { CSSProperties } from 'react';
import { motion } from 'motion/react';
import type { Card as CardData, PlayerView } from '@least-count/engine';
import { isMatchingSelection, isWildIn, playerById, sortHand } from '../../game/view';
import { AlertIcon, Button, Card, cardAccessibleName, CheckIcon, ClockIcon, Pill } from '../../ui';

export interface PlayerAreaProps {
  view: PlayerView;
  fourColor: boolean;
  selected: readonly CardData[];
  onToggle: (card: CardData) => void;
  onDrop: () => void;
  onShow: () => void;
  /** Seconds left on your turn timer, or null when it's off or not your turn. */
  secondsLeft: number | null;
  /** You're eliminated with no way back: watch, or skip to the result. */
  spectating: boolean;
  /** Solo only. */
  onSkipToEnd?: (() => void) | undefined;
  error: string | null;
}

/** Your hand, a status line saying what to do, and the Drop / SHOW buttons. */
export function PlayerArea({
  view,
  fourColor,
  selected,
  onToggle,
  onDrop,
  onShow,
  secondsLeft,
  spectating,
  onSkipToEnd,
  error,
}: PlayerAreaProps) {
  const yourTurn = view.currentPlayerId === view.you;
  const canSelect = yourTurn && view.phase === 'AWAITING_ACTION';
  const hand = sortHand(view.hand);
  const selectedIds = new Set(selected.map((c) => c.id));
  const matching = isMatchingSelection(view, selected);
  const limit = view.config.showLimit;

  return (
    <section aria-label="Your hand" className="flex flex-col items-center gap-3 px-2 pb-3">
      <StatusLine view={view} spectating={spectating} secondsLeft={secondsLeft} />

      {spectating ? (
        onSkipToEnd && <Button onClick={onSkipToEnd}>Skip to the result</Button>
      ) : (
        <div
          key={view.roundNumber}
          className="flex min-h-28 items-end justify-center pt-4 sm:min-h-36"
          style={{ '--overlap': hand.length > 6 ? '1.6rem' : '1rem' } as CSSProperties}
        >
          {hand.map((card, i) => {
            const isSelected = selectedIds.has(card.id);
            const wild = isWildIn(view, card);
            return (
              <motion.button
                key={card.id}
                layoutId={card.id}
                type="button"
                disabled={!canSelect}
                aria-pressed={isSelected}
                aria-label={cardAccessibleName(card, wild)}
                onClick={() => onToggle(card)}
                initial={{ opacity: 0, y: 60 }}
                animate={{ opacity: 1, y: 0 }}
                // The stagger only applies to the deal; layout moves (to the pile) start at once.
                transition={{
                  type: 'spring',
                  stiffness: 380,
                  damping: 30,
                  opacity: { delay: i * 0.04 },
                  y: { type: 'spring', stiffness: 380, damping: 30, delay: i * 0.04 },
                }}
                className="-ml-(--overlap) first:ml-0 rounded-lg enabled:cursor-pointer disabled:cursor-default"
              >
                <Card
                  card={card}
                  size="fluid"
                  className="w-16 sm:w-20 md:w-24"
                  selected={isSelected}
                  wild={wild}
                  fourColor={fourColor}
                />
              </motion.button>
            );
          })}
        </div>
      )}

      {!spectating && (
        <div className="flex w-full max-w-md items-center justify-between gap-3">
          <div className="numeric flex flex-col leading-tight">
            <span className="text-xs text-text-muted">Your hand</span>
            <span className="text-2xl font-bold">{view.handTotal}</span>
            <span className="text-xs text-text-muted">
              Show at {limit === 'any' ? 'any total' : `≤ ${limit}`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              disabled={!canSelect || selected.length === 0}
              onClick={onDrop}
              icon={matching ? <CheckIcon /> : undefined}
              className={matching ? 'border-valid text-valid' : ''}
            >
              {matching ? 'Match' : 'Drop'}
              {selected.length > 1 && ` ${selected.length}`}
            </Button>
            <Button
              variant="primary"
              size="lg"
              disabled={!(canSelect && view.canShow)}
              onClick={onShow}
              className={canSelect && view.canShow ? 'shadow-glow-primary' : ''}
            >
              Show
            </Button>
          </div>
        </div>
      )}

      {error && (
        <Pill tone="danger" icon={<AlertIcon />} className="whitespace-normal">
          {error}
        </Pill>
      )}
    </section>
  );
}

function StatusLine({
  view,
  spectating,
  secondsLeft,
}: {
  view: PlayerView;
  spectating: boolean;
  secondsLeft: number | null;
}) {
  const current = playerById(view, view.currentPlayerId);
  const yourTurn = current?.id === view.you;
  let text: string;
  if (spectating) text = "You're out. The bots play on.";
  else if (!yourTurn) text = current ? `${current.name} is playing…` : '';
  else if (view.phase === 'AWAITING_DRAW') {
    const from = playerById(view, view.openPile.at(-2)?.playerId ?? null)?.name;
    text = from
      ? `Draw from the closed pile, or take one of ${from}'s cards`
      : 'Draw from the closed pile';
  } else if (view.hand.length === 0) text = 'Your hand is empty: call Show';
  else text = view.canShow ? 'Your turn: drop, or call Show' : 'Your turn: pick cards to drop';

  return (
    <p
      aria-live="polite"
      className={`flex min-h-7 items-center gap-2 text-center text-sm ${yourTurn ? 'font-semibold text-primary' : 'text-text'}`}
    >
      {yourTurn && secondsLeft !== null && (
        <span
          className={`numeric inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${
            secondsLeft <= 5 ? 'bg-danger text-on-danger' : 'bg-primary text-on-primary'
          }`}
        >
          <ClockIcon />
          {secondsLeft}s
        </span>
      )}
      {text}
    </p>
  );
}
