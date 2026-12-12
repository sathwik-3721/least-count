import { useEffect, useRef } from 'react';
import type { PlayerId } from '@least-count/engine';
import type { LogEntry } from '@least-count/protocol';
import { cueFor, playCue, unlockAudio, vibrate } from './sound';

/** The turn timer's warning starts this many seconds from the end. */
const WARN_SECONDS = 5;

/**
 * Sounds and vibration for the table: each new move in the log, your turn starting, and the last
 * seconds of your turn timer. `secondsLeft` must be null unless it's your turn.
 */
export function useGameFeedback({
  on,
  log,
  you,
  yourTurn,
  secondsLeft,
}: {
  on: boolean;
  log: readonly LogEntry[];
  you: PlayerId;
  yourTurn: boolean;
  secondsLeft: number | null;
}) {
  useEffect(() => {
    if (!on) return;
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, [on]);

  // Log ids only go up, so anything above the last one seen is new.
  const seen = useRef(log.at(-1)?.id ?? 0);
  useEffect(() => {
    const fresh = log.filter((e) => e.id > seen.current);
    seen.current = Math.max(seen.current, log.at(-1)?.id ?? 0);
    if (!on) return;
    // One move can write several entries (a Show, then the match win): play only the last.
    const cue = fresh
      .map((e) => cueFor(e, you))
      .filter((c) => c !== null)
      .at(-1);
    if (cue) playCue(cue);
    if (cue === 'show' || cue === 'badShow') vibrate(cue === 'show' ? 40 : [40, 60, 40]);
  }, [on, log, you]);

  const wasYourTurn = useRef(yourTurn);
  useEffect(() => {
    if (on && yourTurn && !wasYourTurn.current) {
      playCue('turn');
      vibrate(30);
    }
    wasYourTurn.current = yourTurn;
  }, [on, yourTurn]);

  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    if (!on || secondsLeft === null || secondsLeft < 1 || secondsLeft > WARN_SECONDS) {
      lastTick.current = null;
      return;
    }
    if (secondsLeft === lastTick.current) return;
    lastTick.current = secondsLeft;
    playCue('tick');
    if (secondsLeft === WARN_SECONDS) vibrate([20, 40, 20]);
  }, [on, secondsLeft]);
}
