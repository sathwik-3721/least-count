import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { TableOrientation } from './storage';

/** `screen.orientation.lock` isn't in every TypeScript DOM lib, and isn't in every browser. */
interface LockableOrientation {
  lock?: (orientation: 'portrait' | 'landscape') => Promise<void>;
  unlock?: () => void;
}

const lockable = (): LockableOrientation | undefined =>
  typeof screen === 'undefined' ? undefined : (screen.orientation as LockableOrientation);

/** Phones and tablets: where holding the device the other way is an option at all. */
const TOUCH = '(pointer: coarse)';

function useMedia(query: string | null): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (!query || typeof matchMedia === 'undefined') return () => {};
      const list = matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => (query && typeof matchMedia !== 'undefined' ? matchMedia(query).matches : false),
    () => false,
  );
}

export interface OrientationLock {
  /** On a touch device held the other way from the player's choice. */
  mismatch: boolean;
  /** Whether this browser could lock the screen (fullscreen, then lock). Android Chrome can. */
  canLock: boolean;
  /** Tries the lock again. It needs a tap or a click, so the hint's button calls it. */
  lock: () => void;
}

/**
 * Keeps the table the way the player chose in "Your display". Where the browser allows it
 * (Android Chrome), it goes fullscreen and locks the orientation. Elsewhere (iOS Safari,
 * desktops) it can't, so `mismatch` says when to ask the player to turn the device. `auto`
 * changes nothing. Leaving the table unlocks it and leaves fullscreen.
 */
export function useOrientationLock(orientation: TableOrientation): OrientationLock {
  const want = orientation === 'auto' ? null : orientation;
  const touch = useMedia(want ? TOUCH : null);
  const matches = useMedia(want ? `(orientation: ${want})` : null);
  const enteredFullscreen = useRef(false);
  const [canLock] = useState(
    () =>
      typeof document !== 'undefined' &&
      document.fullscreenEnabled === true &&
      typeof lockable()?.lock === 'function',
  );

  const lock = useCallback(() => {
    if (!want || !canLock) return;
    const run = async () => {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        enteredFullscreen.current = true;
      }
      await lockable()?.lock?.(want);
    };
    // Refused (no tap to go on, or the browser says no): the hint stays up instead.
    run().catch(() => {});
  }, [want, canLock]);

  // Try at once: in solo the table opens straight from a tap on Start, which still counts.
  useEffect(() => {
    if (!want) return;
    lock();
    return () => {
      lockable()?.unlock?.();
      if (enteredFullscreen.current && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      enteredFullscreen.current = false;
    };
  }, [want, lock]);

  return { mismatch: want !== null && touch && !matches, canLock, lock };
}
