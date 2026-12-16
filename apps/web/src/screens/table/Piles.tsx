import { useRef, type Ref } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { rankLabel, type Card as CardData, type PlayerView } from '@least-count/engine';
import { isWildIn, playerById } from '../../game/view';
import { Card, cardAccessibleName, CheckIcon, EASE_OUT, Pill, StarIcon, tilt } from '../../ui';
import { isDrawGesture } from './useHandDrag';

export interface PilesProps {
  view: PlayerView;
  fourColor: boolean;
  /** Set when it's your turn to draw. */
  onDrawClosed?: (() => void) | undefined;
  onTakeOpen?: ((card: CardData) => void) | undefined;
  /** Online: the draw the server hasn't answered yet ('closed', or a pickable card's id). */
  pendingDraw?: string | null;
  /** The open pile, as the target for cards dragged from the hand. */
  dropZoneRef?: Ref<HTMLDivElement> | undefined;
  /** While cards are dragged from the hand: what releasing them would do. */
  dropHint?: { text: string; matching: boolean; over: boolean } | null | undefined;
  /** The deal animation is playing: the Open Joker stays face-down until it ends. */
  dealing?: boolean;
}

const CARD_W = 'w-12 min-[380px]:w-14 sm:w-18 md:w-20 landscape-short:w-12';
/** How many buried cards peek out from under the open pile. */
const BURIED_SHOWN = 3;

/** The closed pile with the Open Joker tucked under it, and the open (discard) pile. */
export function Piles({
  view,
  fourColor,
  onDrawClosed,
  onTakeOpen,
  pendingDraw = null,
  dropZoneRef,
  dropHint,
  dealing = false,
}: PilesProps) {
  const pile = view.openPile;
  const top = pile.at(-1);
  const below = pile.at(-2);
  const pickableIds = new Set(view.pickableCards.map((c) => c.id));
  const buried = pile.slice(0, -2).flatMap((g) => g.cards);
  const nameOf = (id: string | null) =>
    id === null ? 'Start card' : id === view.you ? 'You' : (playerById(view, id)?.name ?? '');
  const dragged = useRef(false);

  return (
    <div className="flex items-start justify-center gap-4 min-[380px]:gap-6 sm:gap-10">
      {/* Closed pile over the sideways Open Joker */}
      <div className="flex flex-col items-center gap-2 landscape-short:gap-1">
        <div className="relative">
          <div className="absolute top-1/2 -left-6 -translate-y-1/2 [perspective:600px] sm:-left-8">
            {dealing ? (
              <Card faceDown size="fluid" className={`${CARD_W} rotate-90`} />
            ) : (
              // Turned up once the deal is done.
              <motion.div
                key={view.openJoker.id}
                initial={{ rotateX: 90 }}
                animate={{ rotateX: 0 }}
                transition={{ duration: 0.3, ease: EASE_OUT }}
              >
                <Card
                  card={view.openJoker}
                  wild
                  fourColor={fourColor}
                  size="fluid"
                  className={`${CARD_W} rotate-90`}
                />
              </motion.div>
            )}
          </div>
          <motion.button
            type="button"
            data-deal-origin
            disabled={!onDrawClosed}
            onPointerDown={() => (dragged.current = false)}
            onClick={() => {
              if (!dragged.current) onDrawClosed?.();
            }}
            aria-label={`Closed pile, ${view.closedCount} cards${onDrawClosed ? ': draw a card' : ''}`}
            whileHover={onDrawClosed ? { y: -4 } : {}}
            whileTap={onDrawClosed ? { scale: 0.97 } : {}}
            // Drag the top card down toward your hand to draw it.
            drag={onDrawClosed ? 'y' : false}
            dragSnapToOrigin
            dragElastic={0.5}
            onDragStart={() => (dragged.current = true)}
            onDragEnd={(_, info) => {
              if (isDrawGesture(info.offset.y, info.velocity.y)) onDrawClosed?.();
            }}
            transition={{ type: 'spring', duration: 0.25, bounce: 0 }}
            className={`relative block rounded-lg ${onDrawClosed ? 'cursor-grab' : 'cursor-default'}`}
          >
            {view.closedCount > 2 && (
              <Card
                faceDown
                size="fluid"
                className={`${CARD_W} absolute top-2 left-2 opacity-80`}
              />
            )}
            {view.closedCount > 1 && (
              <Card faceDown size="fluid" className={`${CARD_W} absolute top-1 left-1`} />
            )}
            <Card
              faceDown
              size="fluid"
              className={`${CARD_W} relative ${onDrawClosed ? 'shadow-glow-valid' : ''} ${pendingDraw === 'closed' ? 'brightness-60' : ''}`}
            />
            {onDrawClosed && (
              <span
                aria-hidden
                className="pointer-events-none absolute -inset-1.5 animate-ring-breathe rounded-xl border-2 border-valid"
              />
            )}
          </motion.button>
        </div>
        <span className="numeric text-xs text-text">
          {onDrawClosed ? <strong className="text-valid">Draw</strong> : `${view.closedCount} left`}
        </span>
        <Pill tone="joker" icon={<StarIcon />} className="text-xs">
          {rankLabel(view.openJoker.rank)}s are 0
        </Pill>
      </div>

      {/* Open pile: the last two drops side by side, over a few buried cards */}
      <div className="flex flex-col items-center gap-2 landscape-short:gap-1">
        <div
          ref={dropZoneRef}
          role="group"
          aria-label="Open pile"
          className="relative flex items-end gap-3"
        >
          {buried.length > 0 && (
            <div aria-hidden className="absolute inset-0 -z-0 flex items-end justify-center">
              {buried.slice(-BURIED_SHOWN).map((card, i) => (
                <span
                  key={card.id}
                  className="absolute bottom-6"
                  style={{
                    transform: `translateX(${(i - 1) * 6}px) rotate(${tilt(card.id, 10)}deg)`,
                  }}
                >
                  <Card
                    card={card}
                    size="fluid"
                    className={`${CARD_W} brightness-75`}
                    fourColor={fourColor}
                  />
                </span>
              ))}
            </div>
          )}
          {below && (
            <DropGroupView
              cards={below.cards}
              label={nameOf(below.playerId)}
              dim={!onTakeOpen}
              view={view}
              fourColor={fourColor}
              pickable={onTakeOpen ? pickableIds : undefined}
              onPick={onTakeOpen}
              pendingId={pendingDraw}
            />
          )}
          {top && (
            <DropGroupView
              cards={top.cards}
              label={nameOf(top.playerId)}
              highlight={view.phase === 'AWAITING_ACTION' && top.playerId !== null}
              view={view}
              fourColor={fourColor}
            />
          )}

          <AnimatePresence>
            {dropHint && (
              <motion.div
                aria-hidden
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: dropHint.over ? 1.05 : 1 }}
                exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}
                transition={{ type: 'spring', duration: 0.25, bounce: 0 }}
                className={`pointer-events-none absolute -inset-4 rounded-2xl border-2 border-dashed ${
                  dropHint.matching ? 'border-valid' : 'border-primary'
                } ${dropHint.over ? (dropHint.matching ? 'bg-valid/15' : 'bg-primary/15') : ''}`}
              >
                <span
                  className={`absolute -top-4 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ${
                    dropHint.matching ? 'bg-valid text-bg' : 'bg-primary text-on-primary'
                  }`}
                >
                  {dropHint.matching && <CheckIcon />}
                  {dropHint.text}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        {buried.length > 0 && (
          <span className="numeric text-xs text-text-muted">+{buried.length} older</span>
        )}
      </div>
    </div>
  );
}

function DropGroupView({
  cards,
  label,
  view,
  fourColor,
  dim = false,
  highlight = false,
  pickable,
  onPick,
  pendingId = null,
}: {
  cards: readonly CardData[];
  label: string;
  view: PlayerView;
  fourColor: boolean;
  dim?: boolean;
  highlight?: boolean;
  pickable?: Set<string> | undefined;
  onPick?: ((card: CardData) => void) | undefined;
  pendingId?: string | null;
}) {
  const dragged = useRef(false);
  const anyPickable = cards.some((c) => pickable?.has(c.id)) && onPick !== undefined;

  return (
    <figure
      className={`relative flex flex-col items-center gap-1.5 transition-opacity duration-200 ${dim ? 'opacity-60' : ''}`}
    >
      {/* Pickable cards fan apart, so each one is easy to grab. */}
      <div
        className={`flex transition-[gap] duration-200 ${anyPickable ? '-space-x-4 sm:-space-x-5' : '-space-x-8 sm:-space-x-10'}`}
      >
        {cards.map((card) => {
          const canPick = pickable?.has(card.id) && onPick;
          const wild = isWildIn(view, card);
          const face = (
            <Card
              card={card}
              size="fluid"
              className={`${CARD_W} ${canPick ? 'shadow-glow-valid' : ''} ${card.id === pendingId ? 'brightness-60' : ''}`}
              wild={wild}
              fourColor={fourColor}
            />
          );
          return (
            <motion.div
              key={card.id}
              layoutId={card.id}
              initial={{ opacity: 0, scale: 0.92, y: -20 }}
              animate={{ opacity: 1, scale: 1, y: 0, rotate: canPick ? 0 : tilt(card.id) }}
              transition={{ type: 'spring', duration: 0.35, bounce: 0.1 }}
              className="relative"
            >
              {canPick ? (
                <motion.button
                  type="button"
                  onPointerDown={() => (dragged.current = false)}
                  onClick={() => {
                    if (!dragged.current) onPick(card);
                  }}
                  whileHover={{ y: -6 }}
                  whileTap={{ scale: 0.97 }}
                  drag="y"
                  dragSnapToOrigin
                  dragElastic={0.5}
                  onDragStart={() => (dragged.current = true)}
                  onDragEnd={(_, info) => {
                    if (isDrawGesture(info.offset.y, info.velocity.y)) onPick(card);
                  }}
                  transition={{ type: 'spring', duration: 0.25, bounce: 0 }}
                  className="relative block cursor-grab rounded-lg"
                  aria-label={`Take ${cardAccessibleName(card, wild)}`}
                >
                  <span
                    aria-hidden
                    className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-valid px-2 py-px text-[11px] font-bold text-bg shadow-card"
                  >
                    Take
                  </span>
                  {face}
                </motion.button>
              ) : (
                face
              )}
            </motion.div>
          );
        })}
      </div>
      <figcaption
        className={`max-w-24 truncate text-xs ${highlight ? 'font-semibold text-primary' : 'text-text'}`}
      >
        {label}
      </figcaption>
    </figure>
  );
}
