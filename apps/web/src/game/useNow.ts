import { useEffect, useState } from 'react';

/** The current time, refreshed every `intervalMs` while `active`. For countdown displays. */
export function useNow(active: boolean, intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, intervalMs);
    const first = setTimeout(tick, 0);
    return () => {
      clearInterval(timer);
      clearTimeout(first);
    };
  }, [active, intervalMs]);
  return now;
}

/** Whole seconds left until `startedAt + seconds`, never below 0 or above `seconds`. */
export function secondsLeft(startedAt: number, seconds: number, now: number): number {
  return Math.min(seconds, Math.max(0, Math.ceil((startedAt + seconds * 1000 - now) / 1000)));
}
