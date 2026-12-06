import { motion } from 'motion/react';
import { rankLabel, type Card as CardData, type PlayerView } from '@least-count/engine';
import { isWildIn, playerById } from '../../game/view';
import { Card, cardAccessibleName, Pill, StarIcon } from '../../ui';

export interface PilesProps {
  view: PlayerView;
  fourColor: boolean;
  /** Set when it's your turn to draw. */
  onDrawClosed?: (() => void) | undefined;
  onTakeOpen?: ((card: CardData) => void) | undefined;
}

const CARD_W = 'w-14 sm:w-18 md:w-20';

/** The closed pile with the Open Joker tucked under it, and the open (discard) pile. */
export function Piles({ view, fourColor, onDrawClosed, onTakeOpen }: PilesProps) {
  const pile = view.openPile;
  const top = pile.at(-1);
  const below = pile.at(-2);
  const pickableIds = new Set(view.pickableCards.map((c) => c.id));
  const olderCount = pile.slice(0, -2).reduce((n, g) => n + g.cards.length, 0);
  const nameOf = (id: string | null) =>
    id === null ? 'Start card' : id === view.you ? 'You' : (playerById(view, id)?.name ?? '');

  return (
    <div className="flex items-start justify-center gap-6 sm:gap-10">
      {/* Closed pile over the sideways Open Joker */}
      <div className="flex flex-col items-center gap-2">
        <div className="relative">
          <div className="absolute top-1/2 -left-6 -translate-y-1/2 sm:-left-8">
            <Card
              card={view.openJoker}
              wild
              fourColor={fourColor}
              size="fluid"
              className={`${CARD_W} rotate-90`}
            />
          </div>
          <button
            type="button"
            disabled={!onDrawClosed}
            onClick={onDrawClosed}
            aria-label={`Closed pile, ${view.closedCount} cards${onDrawClosed ? ': draw a card' : ''}`}
            className={`relative block rounded-lg ${onDrawClosed ? 'cursor-pointer' : 'cursor-default'}`}
          >
            {view.closedCount > 1 && (
              <Card faceDown size="fluid" className={`${CARD_W} absolute top-1 left-1`} />
            )}
            <Card
              faceDown
              size="fluid"
              className={`${CARD_W} relative ${onDrawClosed ? 'animate-pulse shadow-glow-valid' : ''}`}
            />
          </button>
        </div>
        <span className="numeric text-xs text-text">
          {onDrawClosed ? <strong className="text-valid">Draw</strong> : `${view.closedCount} left`}
        </span>
        <Pill tone="joker" icon={<StarIcon />} className="text-xs">
          {rankLabel(view.openJoker.rank)}s are 0
        </Pill>
      </div>

      {/* Open pile: the last two drops, side by side */}
      <div className="flex flex-col items-center gap-2" aria-label="Open pile">
        <div className="flex items-end gap-3">
          {below && (
            <DropGroupView
              cards={below.cards}
              label={nameOf(below.playerId)}
              dim={!onTakeOpen}
              view={view}
              fourColor={fourColor}
              pickable={onTakeOpen ? pickableIds : undefined}
              onPick={onTakeOpen}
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
        </div>
        {olderCount > 0 && (
          <span className="numeric text-xs text-text-muted">+{olderCount} older</span>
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
}: {
  cards: readonly CardData[];
  label: string;
  view: PlayerView;
  fourColor: boolean;
  dim?: boolean;
  highlight?: boolean;
  pickable?: Set<string> | undefined;
  onPick?: ((card: CardData) => void) | undefined;
}) {
  return (
    <figure className={`flex flex-col items-center gap-1.5 ${dim ? 'opacity-60' : ''}`}>
      <div className="flex -space-x-8 sm:-space-x-10">
        {cards.map((card) => {
          const canPick = pickable?.has(card.id) && onPick;
          const face = (
            <Card
              card={card}
              size="fluid"
              className={`${CARD_W} ${canPick ? 'shadow-glow-valid' : ''}`}
              wild={isWildIn(view, card)}
              fourColor={fourColor}
            />
          );
          return (
            <motion.div
              key={card.id}
              layoutId={card.id}
              initial={{ opacity: 0, scale: 0.7, y: -30 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            >
              {canPick ? (
                <button
                  type="button"
                  onClick={() => onPick(card)}
                  className="block cursor-pointer rounded-lg transition-transform hover:-translate-y-1"
                  aria-label={`Take ${cardAccessibleName(card, isWildIn(view, card))}`}
                >
                  {face}
                </button>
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
