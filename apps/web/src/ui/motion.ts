/** Shared motion values, so every animation in the app speaks the same language. */

/** Matches --ease-out in index.css: starts fast, so the UI feels responsive. */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
/** Matches --ease-in-out: for things moving across the screen. */
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;
/** Matches --ease-drawer: sheets and drawers. */
export const EASE_DRAWER = [0.32, 0.72, 0, 1] as const;

/** A crisp, non-bouncy spring for UI state (selection, lifts). */
export const SPRING_UI = { type: 'spring', duration: 0.3, bounce: 0 } as const;
/** A touch of bounce, for rare moments (deal, reveal, celebration). */
export const SPRING_SOFT = { type: 'spring', duration: 0.5, bounce: 0.2 } as const;

/** The deal animation: the riffle shuffle, then each card's flight from the deck to a seat. */
export const SHUFFLE_MS = 500;
export const DEAL_FLIGHT_MS = 450;

/**
 * A small, stable angle for a card from its id, between -max and +max degrees. Discarded cards
 * land a little crooked, like a real pile, and keep the same angle on every render.
 */
export function tilt(id: string, max = 4): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 1000) / 1000) * 2 * max - max;
}

/** Fraction of a countdown still left (1 → 0), for rings and bars. */
export function fractionLeft(startedAt: number, seconds: number, now: number): number {
  if (seconds <= 0) return 0;
  return Math.min(1, Math.max(0, (startedAt + seconds * 1000 - now) / (seconds * 1000)));
}
