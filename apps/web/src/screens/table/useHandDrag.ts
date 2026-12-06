import { useRef, useState, type RefObject } from 'react';
import type { Card } from '@least-count/engine';

/** A drag in progress from the hand: the cards it would drop, and whether it's over the pile. */
export interface HandDrag {
  cards: readonly Card[];
  over: boolean;
}

export interface Point {
  x: number;
  y: number;
}

/** Extra reach around the open pile, so a drop near the edge still counts. */
const ZONE_PAD = 28;
/** A quick upward flick drops even short of the pile (px offset, px/s velocity). */
const FLICK_OFFSET = -60;
const FLICK_VELOCITY = -500;

/**
 * Drag-to-drop from the hand onto the open pile. Grab a selected card and the whole selection
 * goes; grab any other card and just that one goes. Tap-to-select and the Drop button still
 * work: this is only a faster way to play.
 */
export function useHandDrag(
  selected: readonly Card[],
  zone: RefObject<HTMLElement | null>,
  drop: (cards: readonly Card[]) => void,
) {
  const [drag, setDrag] = useState<HandDrag | null>(null);
  // Motion calls the handlers it captured at drag start, so keep the live cards in a ref.
  const cards = useRef<readonly Card[] | null>(null);

  const isOver = (p: Point) => {
    const r = zone.current?.getBoundingClientRect();
    return (
      !!r &&
      p.x > r.left - ZONE_PAD &&
      p.x < r.right + ZONE_PAD &&
      p.y > r.top - ZONE_PAD &&
      p.y < r.bottom + ZONE_PAD
    );
  };

  return {
    drag,
    start(card: Card) {
      const group = selected.some((c) => c.id === card.id) ? selected : [card];
      cards.current = group;
      setDrag({ cards: group, over: false });
    },
    move(point: Point) {
      const over = isOver(point);
      setDrag((d) => (d && d.over !== over ? { ...d, over } : d));
    },
    /** Returns true if the cards were dropped. */
    end(point: Point, offsetY: number, velocityY: number): boolean {
      const group = cards.current;
      cards.current = null;
      setDrag(null);
      if (!group) return false;
      const flick = offsetY < FLICK_OFFSET && velocityY < FLICK_VELOCITY;
      if (!isOver(point) && !flick) return false;
      drop(group);
      return true;
    },
  };
}

/** A pointer event's position on screen, for hit-testing against the drop zone. */
export function pointOf(event: MouseEvent | TouchEvent | PointerEvent): Point {
  if ('clientX' in event) return { x: event.clientX, y: event.clientY };
  const touch = event.changedTouches[0];
  return { x: touch?.clientX ?? 0, y: touch?.clientY ?? 0 };
}

/** A card dragged down from a pile toward the hand: far enough, or flicked, counts as a draw. */
export function isDrawGesture(offsetY: number, velocityY: number): boolean {
  return offsetY > 70 || (offsetY > 24 && velocityY > 500);
}
