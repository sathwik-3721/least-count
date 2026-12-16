import { useRef, type CSSProperties } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { isWithinShowLimit, type Card as CardData, type PlayerView } from '@least-count/engine';
import {
  dropLabel,
  isMatchingSelection,
  isWildIn,
  playerById,
  sameRankIds,
  showNeedsHold,
  sortHand,
} from '../../game/view';
import {
  AlertIcon,
  AnimatedNumber,
  Button,
  Card,
  cardAccessibleName,
  CheckIcon,
  EASE_OUT,
  HintIcon,
  HoldButton,
  SPRING_UI,
  TimerRing,
} from '../../ui';
import type { ClientAction } from '@least-count/protocol';
import { pointOf, type Point } from './useHandDrag';

/** Drag-to-drop wiring from the table. Leave out and the hand is tap-only. */
export interface HandDragHandlers {
  start: (card: CardData) => void;
  move: (point: Point) => void;
  end: (point: Point, offsetY: number, velocityY: number) => boolean;
}

export interface PlayerAreaProps {
  view: PlayerView;
  fourColor: boolean;
  /** Tick the cards that match the pile, on your turn. */
  matchMarks?: boolean;
  /** The card you drew last, tagged "New". */
  newCardId?: string | null;
  /** Online: your move, while the server hasn't answered yet. */
  pending?: ClientAction | null;
  selected: readonly CardData[];
  onToggle: (card: CardData) => void;
  onDrop: () => void;
  onShow: () => void;
  /** Seconds left on your turn timer, or null when it's off or not your turn. */
  secondsLeft: number | null;
  /** The same timer as a fraction (1 → 0), for the ring. */
  timerFraction?: number | null;
  /** You're eliminated with no way back: watch, or skip to the result. */
  spectating: boolean;
  /** Solo only. */
  onSkipToEnd?: (() => void) | undefined;
  error: string | null;
  /** Solo only: ask for a hint. Leave out and there's no Hint button. */
  onHint?: (() => void) | undefined;
  /** The hint, in words, while it still applies. */
  hint?: string | null;
  drag?: HandDragHandlers | undefined;
  /** The deal animation is playing: the hand stays empty, then its cards turn face-up. */
  dealing?: boolean;
}

/**
 * How far the hand fans, growing with the number of cards: two cards barely turn, six or more
 * reach the full spread. Returns the outer cards' angle (degrees) and drop (px).
 */
function fanFor(cards: number) {
  return { degrees: Math.min(6, (cards - 1) * 1.2), arch: Math.min(10, (cards - 1) * 2) };
}

/** Your hand, a status line saying what to do, and the Drop / SHOW buttons. */
export function PlayerArea({
  view,
  fourColor,
  matchMarks = false,
  newCardId = null,
  pending = null,
  selected,
  onToggle,
  onDrop,
  onShow,
  secondsLeft,
  timerFraction = null,
  spectating,
  onSkipToEnd,
  error,
  onHint,
  hint = null,
  drag,
  dealing = false,
}: PlayerAreaProps) {
  const yourTurn = !dealing && view.currentPlayerId === view.you;
  const canSelect = yourTurn && view.phase === 'AWAITING_ACTION';
  const canAct = view.phase === 'AWAITING_ACTION' || view.phase === 'AWAITING_DRAW';
  const hand = sortHand(view.hand);
  const pendingIds = pending?.type === 'DROP' ? pending.cardIds : [];
  const selectedIds = new Set([...selected.map((c) => c.id), ...pendingIds]);
  const hints = sameRankIds(hand, selected);
  const label = dropLabel(view, selected);
  const limit = view.config.showLimit;
  const canShowNow = canSelect && view.canShow;
  // Nothing to explain with no limit, and a tied Show was just turned down whatever the total.
  const explainShow = limit !== 'any' && !dealing && !view.showTied;
  const lowEnough = explainShow && isWithinShowLimit(view.handTotal, limit);
  // A drag ends with a click on the same card; this swallows it so the drag doesn't also toggle.
  const dragged = useRef(false);
  const mid = (hand.length - 1) / 2;
  const fan = fanFor(hand.length);

  return (
    // Sideways on a phone it's one row: hand total, the hand, then the buttons.
    <section
      aria-label="Your hand"
      className="flex flex-col items-center gap-3 px-2 pb-safe landscape-short:grid landscape-short:grid-cols-[auto_minmax(0,1fr)_auto] landscape-short:gap-x-4 landscape-short:gap-y-0 landscape-short:pb-1"
    >
      <StatusLine
        view={view}
        dealing={dealing}
        spectating={spectating}
        secondsLeft={secondsLeft}
        timerFraction={timerFraction}
      />

      {spectating ? (
        onSkipToEnd && (
          <Button
            onClick={onSkipToEnd}
            className="landscape-short:col-span-3 landscape-short:justify-self-center"
          >
            Skip to the result
          </Button>
        )
      ) : (
        <div
          key={view.roundNumber}
          data-deal-target={view.you}
          className="flex min-h-28 items-end justify-center pt-6 [perspective:800px] sm:min-h-36 landscape-short:order-2 landscape-short:min-h-20 landscape-short:pt-2"
          style={{ '--overlap': hand.length > 6 ? '1.6rem' : '1rem' } as CSSProperties}
        >
          {(dealing ? [] : hand).map((card, i) => {
            const isSelected = selectedIds.has(card.id);
            const hint = hints.has(card.id);
            const wild = isWildIn(view, card);
            const matches = matchMarks && canSelect && isMatchingSelection(view, [card]);
            const isNew = card.id === newCardId;
            // One badge per card, the most useful first.
            const mark = hint
              ? 'same'
              : isSelected
                ? null
                : matches
                  ? 'match'
                  : isNew
                    ? 'new'
                    : null;
            // -1 at the left end of the fan, 0 in the middle, 1 at the right end.
            const t = mid === 0 ? 0 : (i - mid) / mid;
            const arch = t * t * fan.arch;
            const canDrag = canSelect && drag !== undefined;
            return (
              <motion.button
                key={card.id}
                layoutId={card.id}
                type="button"
                disabled={!canSelect}
                aria-pressed={isSelected}
                aria-label={`${cardAccessibleName(card, wild)}${isNew ? ', just drawn' : ''}${matches ? ', matches the pile' : ''}${hint ? ', same rank as your pick' : ''}`}
                onPointerDown={() => (dragged.current = false)}
                onClick={() => {
                  if (dragged.current) return;
                  onToggle(card);
                }}
                drag={canDrag}
                dragSnapToOrigin
                dragElastic={0.7}
                dragMomentum={false}
                whileDrag={{ scale: 1.08, zIndex: 50 }}
                onDragStart={() => {
                  dragged.current = true;
                  drag?.start(card);
                }}
                onDrag={(event) => drag?.move(pointOf(event))}
                onDragEnd={(event, info) => {
                  drag?.end(pointOf(event), info.offset.y, info.velocity.y);
                }}
                // Dealt cards land face-down, then turn up one after another. A card drawn from
                // the closed pile turns up too; one taken from the open pile flies in (layoutId).
                initial={{ opacity: 0, rotateY: 90 }}
                animate={{ opacity: 1, rotateY: 0 }}
                // The stagger only applies to the deal; layout moves (to the pile) start at once.
                transition={{
                  type: 'spring',
                  stiffness: 380,
                  damping: 30,
                  opacity: { duration: 0.12, delay: i * 0.04 },
                  rotateY: { duration: 0.28, ease: EASE_OUT, delay: i * 0.04 },
                }}
                style={{ zIndex: isSelected ? 20 + i : i }}
                className="relative -ml-(--overlap) rounded-lg first:ml-0 enabled:cursor-grab disabled:cursor-default"
              >
                {/* The fan and the lift live on an inner layer, so the card's flight to the pile
                    (layoutId on the button) isn't fighting a rotation. */}
                <motion.div
                  className="relative origin-bottom"
                  initial={false}
                  animate={{ rotate: t * fan.degrees, y: arch + (isSelected ? -16 : 0) }}
                  whileHover={canSelect ? { y: arch + (isSelected ? -18 : -6) } : {}}
                  whileTap={canSelect ? { scale: 0.97 } : {}}
                  transition={SPRING_UI}
                >
                  <AnimatePresence>
                    {mark && (
                      <motion.span
                        key={mark}
                        aria-hidden
                        initial={{ opacity: 0, y: 4, scale: 0.9 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{ duration: 0.15 }}
                        className="pointer-events-none absolute inset-x-0 -top-5 z-10 flex justify-center"
                      >
                        <span
                          className={`grid h-5 min-w-5 place-items-center rounded-full text-xs font-extrabold shadow-card ${
                            mark === 'new'
                              ? 'bg-primary px-1.5 text-on-primary'
                              : 'bg-valid text-bg'
                          }`}
                        >
                          {mark === 'same' ? '+' : mark === 'match' ? <CheckIcon /> : 'New'}
                        </span>
                      </motion.span>
                    )}
                  </AnimatePresence>
                  <Card
                    card={card}
                    size="fluid"
                    className={`w-16 sm:w-20 md:w-24 landscape-short:w-12 ${pendingIds.includes(card.id) ? 'brightness-60' : ''}`}
                    selected={isSelected}
                    lift={false}
                    wild={wild}
                    fourColor={fourColor}
                  />
                </motion.div>
              </motion.button>
            );
          })}
        </div>
      )}

      {!spectating && (
        <div className="flex w-full max-w-md items-center justify-between gap-3 landscape-short:contents">
          <div className="numeric flex shrink-0 flex-col leading-tight whitespace-nowrap landscape-short:order-1">
            <span className="text-xs text-text-muted">Your hand</span>
            {/* Counts up from 0 once your cards are dealt. */}
            <span className="flex items-baseline gap-1.5">
              <AnimatedNumber value={dealing ? 0 : view.handTotal} className="text-2xl font-bold" />
              {explainShow && !lowEnough && (
                <span className="text-xs text-text-muted">{view.handTotal - limit} over</span>
              )}
            </span>
            <span
              className={`flex items-center gap-1 text-xs ${lowEnough ? 'font-semibold text-valid' : 'text-text-muted'}`}
            >
              {lowEnough && <CheckIcon />}
              Show at {limit === 'any' ? 'any total' : `≤ ${limit}`}
              {lowEnough && <span className="sr-only">: low enough</span>}
            </span>
          </div>
          <div className="flex min-w-0 items-center gap-2 landscape-short:order-3">
            {onHint && (
              <Button
                variant="ghost"
                disabled={!yourTurn || !canAct}
                onClick={onHint}
                aria-label="Hint"
                title="Hint"
                className="text-xl max-sm:px-2"
              >
                <HintIcon />
              </Button>
            )}
            <Button
              disabled={!canSelect || selected.length === 0}
              onClick={onDrop}
              icon={label.matching ? <CheckIcon /> : undefined}
              className={`text-sm max-sm:px-3 sm:text-base ${label.matching ? 'border-valid text-valid shadow-glow-valid' : ''}`}
            >
              <span className="grid">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={canSelect ? label.text : 'idle'}
                    initial={{ opacity: 0, y: 6, filter: 'blur(2px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, y: -6, filter: 'blur(2px)' }}
                    transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                    className="whitespace-nowrap"
                  >
                    {!canSelect ? (
                      'Drop'
                    ) : selected.length === 0 ? (
                      // Phones: the status line already says to tap or drag cards.
                      <>
                        <span className="sm:hidden">Drop</span>
                        <span className="max-sm:hidden">{label.text}</span>
                      </>
                    ) : (
                      // Phones: the tick says it's a match, and the full text would push Show off.
                      <>
                        {label.text.replace(' · no draw', '')}
                        {label.matching && <span className="max-sm:hidden"> · no draw</span>}
                      </>
                    )}
                  </motion.span>
                </AnimatePresence>
              </span>
            </Button>
            <ShowButton
              view={view}
              canShowNow={canShowNow}
              pending={pending?.type === 'SHOW'}
              onShow={onShow}
            />
          </div>
        </div>
      )}

      {/* Kept mounted so screen readers announce each new hint. */}
      {onHint && (
        <p
          aria-live="polite"
          className="text-sm font-semibold text-text landscape-short:order-4 landscape-short:col-span-3 landscape-short:justify-self-center"
        >
          {hint}
        </p>
      )}

      <AnimatePresence>
        {error && (
          <motion.p
            key={error}
            role="alert"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1, x: [0, -5, 5, -3, 3, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, x: { duration: 0.3 } }}
            className="numeric inline-flex items-center gap-1 rounded-full border border-danger bg-danger px-2.5 py-0.5 text-sm font-semibold text-on-danger landscape-short:order-4 landscape-short:col-span-3 landscape-short:justify-self-center"
          >
            <AlertIcon />
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </section>
  );
}

/**
 * SHOW. When there's no Show limit and the hand is over 10, it's a press-and-hold, because a Bad
 * Show is likely there. When Show becomes possible, the button pops once to say so.
 */
function ShowButton({
  view,
  canShowNow,
  pending,
  onShow,
}: {
  view: PlayerView;
  canShowNow: boolean;
  pending: boolean;
  onShow: () => void;
}) {
  const hold = canShowNow && showNeedsHold(view);
  return (
    <motion.div
      className={`transition-[filter] duration-150 ${pending ? 'brightness-60' : ''}`}
      animate={canShowNow ? { scale: [1, 1.06, 1] } : { scale: 1 }}
      transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
    >
      {hold ? (
        <HoldButton
          onConfirm={onShow}
          aria-label="Hold to call Show"
          className="shadow-glow-primary max-sm:px-4"
        >
          Hold to Show
        </HoldButton>
      ) : (
        <Button
          variant="primary"
          size="lg"
          disabled={!canShowNow}
          onClick={onShow}
          className={`max-sm:px-4 ${canShowNow ? 'shadow-glow-primary' : ''}`}
        >
          Show
        </Button>
      )}
    </motion.div>
  );
}

function StatusLine({
  view,
  dealing,
  spectating,
  secondsLeft,
  timerFraction,
}: {
  view: PlayerView;
  dealing: boolean;
  spectating: boolean;
  secondsLeft: number | null;
  timerFraction: number | null;
}) {
  const current = playerById(view, view.currentPlayerId);
  const yourTurn = !dealing && current?.id === view.you;
  let text: string;
  if (dealing) text = 'Dealing…';
  else if (spectating) text = "You're out. Watching the rest of the match.";
  else if (!yourTurn) text = current ? `${current.name} is playing…` : '';
  else if (view.phase === 'AWAITING_DRAW') {
    const from = playerById(view, view.openPile.at(-2)?.playerId ?? null)?.name;
    text = from
      ? `Draw from the closed pile, or take one of ${from}'s cards`
      : 'Draw from the closed pile';
  } else if (view.hand.length === 0) text = 'Your hand is empty: call Show';
  else
    text = view.canShow ? 'Your turn: drop, or call Show' : 'Your turn: tap or drag cards to drop';
  const urgent = secondsLeft !== null && secondsLeft <= 5;

  return (
    <p
      aria-live="polite"
      className={`flex min-h-7 items-center gap-2 text-center text-sm transition-colors duration-200 landscape-short:col-span-3 landscape-short:min-h-6 landscape-short:justify-self-center ${yourTurn ? 'font-semibold text-primary' : 'text-text'}`}
    >
      {yourTurn && secondsLeft !== null && (
        <motion.span
          animate={urgent ? { scale: [1, 1.08, 1] } : { scale: 1 }}
          transition={urgent ? { duration: 1, repeat: Infinity } : { duration: 0.2 }}
          className={`numeric inline-flex items-center gap-1 rounded-full py-0.5 pr-2 pl-1 text-xs font-bold transition-colors duration-200 ${
            urgent ? 'bg-danger text-on-danger' : 'bg-primary text-on-primary'
          }`}
        >
          {timerFraction !== null && (
            <TimerRing
              fraction={timerFraction}
              urgent={false}
              className="size-4 [&_circle:first-child]:stroke-current/25 [&_circle:last-child]:stroke-current"
            />
          )}
          {secondsLeft}s
        </motion.span>
      )}
      {text}
    </p>
  );
}
