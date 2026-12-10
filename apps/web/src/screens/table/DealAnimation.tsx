import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { PlayerView } from '@least-count/engine';
import {
  cardsDealt,
  DEAL_FLIGHT_MS,
  DEAL_SHUFFLE_MS,
  dealAnimationMs,
  dealStaggerMs,
} from '@least-count/protocol';
import { dealOrder } from '../../game/view';
import { Card, EASE_IN_OUT, EASE_OUT, tilt } from '../../ui';

/** How many face-down cards stand in for the deck while it's riffled. */
const DECK_GHOSTS = 8;
/** Opponent seats show a small card stack, so cards shrink as they land there. */
const SEAT_SCALE = 0.45;

export interface DealAnimationProps {
  view: PlayerView;
  /**
   * `deal`: shuffle, then cards fly round the table (blocks input; tap or press a key to skip).
   * `shuffle`: only the riffle, at the closed pile, for a mid-round reshuffle (doesn't block).
   */
  mode: 'deal' | 'shuffle';
  /**
   * The table. The deck is the element marked `data-deal-origin` inside it, and each player's
   * cards fly to the visible element marked `data-deal-target="<playerId>"`.
   */
  rootRef: RefObject<HTMLElement | null>;
  onDone: () => void;
}

interface Box {
  x: number;
  y: number;
  width: number;
}

interface Flight {
  key: string;
  dx: number;
  dy: number;
  scale: number;
  rotate: number;
  delay: number;
}

/** The middle of an element's box, or null if it isn't shown (e.g. a seat hidden at this size). */
function boxOf(el: Element | null): Box | null {
  if (!el || el.getClientRects().length === 0) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, width: r.width };
}

/**
 * The start of a round: the deck is riffled, then dealt one card at a time round the table from
 * the dealer's left. Measures where the seats are when it starts, so it fits every layout.
 * With reduced motion it's skipped.
 */
export function DealAnimation({ view, mode, rootRef, onDone }: DealAnimationProps) {
  const reduce = useReducedMotion();
  const [scene, setScene] = useState<{ deck: Box; flights: Flight[] } | null>(null);
  // Fixed when the deal starts, matching the wait the server (or solo game) puts before turn 1.
  const [duration] = useState(() =>
    mode === 'deal' ? dealAnimationMs(cardsDealt(view)) : DEAL_SHUFFLE_MS + 100,
  );

  useLayoutEffect(() => {
    if (reduce) return;
    // On the table's first render its ref isn't attached yet when this runs (children's layout
    // effects come first), so fall back to the whole page.
    const root: ParentNode = rootRef.current ?? document;
    const deck = boxOf(root.querySelector('[data-deal-origin]'));
    if (!deck) return;
    const targets = new Map<string, Box>();
    for (const el of root.querySelectorAll<HTMLElement>('[data-deal-target]')) {
      const id = el.dataset.dealTarget;
      const box = boxOf(el);
      if (id && box && !targets.has(id)) targets.set(id, box);
    }
    const flights: Flight[] = [];
    if (mode === 'deal') {
      // One card at a time round the table: player 1, player 2, … then round again. The same
      // timing sets when the server (or solo game) starts the first turn.
      const order = dealOrder(view);
      const stagger = dealStaggerMs(order.length);
      order.forEach((id, k) => {
        const to = targets.get(id);
        if (!to) return;
        const key = `${id}-${k}`;
        flights.push({
          key,
          dx: to.x - deck.x,
          dy: to.y - deck.y,
          scale: id === view.you ? 1 : SEAT_SCALE,
          rotate: tilt(key, 10),
          delay: (DEAL_SHUFFLE_MS + k * stagger) / 1000,
        });
      });
    }
    // Measuring has to happen after layout, so this state is set from the effect.
    setScene({ deck, flights });
    // Measured once, when the deal starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (reduce) {
      onDone();
      return;
    }
    const timer = setTimeout(onDone, duration);
    if (mode === 'shuffle') return () => clearTimeout(timer);
    const skip = () => onDone();
    window.addEventListener('keydown', skip);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', skip);
    };
  }, [reduce, mode, duration, onDone]);

  if (reduce) return null;

  const deal = mode === 'deal';
  return (
    <div
      onClick={deal ? onDone : undefined}
      className={`fixed inset-0 z-30 overflow-hidden ${deal ? 'cursor-pointer' : 'pointer-events-none'}`}
      {...(deal ? { role: 'status' } : { 'aria-hidden': true })}
    >
      {deal && <span className="sr-only">Shuffling and dealing round {view.roundNumber}</span>}
      {scene && (
        <div
          aria-hidden
          className="absolute"
          style={{
            left: scene.deck.x - scene.deck.width / 2,
            top: scene.deck.y,
            width: scene.deck.width,
          }}
        >
          {/* The riffle: the deck splits into two halves, which then leaf back together. */}
          {Array.from({ length: DECK_GHOSTS }, (_, i) => {
            const half = i % 2 === 0 ? -1 : 1;
            return (
              <motion.div
                key={`deck-${i}`}
                className="absolute inset-x-0 -translate-y-1/2"
                initial={{ x: 0, y: -i }}
                animate={{
                  x: [0, half * scene.deck.width * 0.6, 0],
                  y: [-i, -i - 4, -i],
                  rotate: [0, half * 6, 0],
                }}
                transition={{
                  duration: DEAL_SHUFFLE_MS / 1000,
                  times: [0, 0.45, 1],
                  ease: EASE_IN_OUT,
                  delay: (i >> 1) * 0.015,
                }}
                style={{ zIndex: i }}
              >
                <Card faceDown size="fluid" className="w-full" />
              </motion.div>
            );
          })}
          {scene.flights.map((f) => (
            <motion.div
              key={f.key}
              className="absolute inset-x-0 -translate-y-1/2"
              style={{ zIndex: DECK_GHOSTS + 1 }}
              initial={{ opacity: 0 }}
              animate={{
                x: [0, f.dx, f.dx],
                y: [0, f.dy, f.dy],
                scale: [1, f.scale, f.scale],
                rotate: [0, f.rotate, f.rotate],
                opacity: [1, 1, 0],
              }}
              transition={{
                duration: DEAL_FLIGHT_MS / 1000,
                times: [0, 0.8, 1],
                ease: EASE_OUT,
                delay: f.delay,
              }}
            >
              <Card faceDown size="fluid" className="w-full" />
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
