import { useEffect, useRef } from 'react';
import type { PlayerView } from '@least-count/engine';
import type { LogEntry } from '@least-count/protocol';

type Cue = 'drop' | 'draw' | 'match' | 'show' | 'bad-show' | 'turn' | 'tick' | 'win';

function playCue(context: AudioContext, cue: Cue) {
  const now = context.currentTime;
  const notes: Record<Cue, number[]> = {
    drop: [260], draw: [440], match: [520, 660], show: [523, 659, 784],
    'bad-show': [220, 185], turn: [660, 880], tick: [880], win: [523, 659, 784, 1047],
  };
  const durations: Record<Cue, number> = {
    drop: 0.09, draw: 0.12, match: 0.1, show: 0.16, 'bad-show': 0.18,
    turn: 0.13, tick: 0.055, win: 0.19,
  };
  notes[cue].forEach((frequency, index) => {
    const start = now + index * (cue === 'win' || cue === 'show' ? 0.11 : 0.07);
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = cue === 'bad-show' ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.11, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durations[cue]);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + durations[cue] + 0.01);
  });
}

function vibrate(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try { navigator.vibrate(pattern); } catch { /* Not supported by this browser. */ }
  }
}

function cueForEntry(entry: LogEntry): Cue | null {
  if (entry.text.includes('won the match')) return 'win';
  if (entry.text.includes('called Show')) return entry.tone === 'danger' ? 'bad-show' : 'show';
  if (entry.text.includes('dropped')) return entry.tone === 'match' ? 'match' : 'drop';
  if (entry.text.includes('drew from') || entry.text.includes('took ')) return 'draw';
  return null;
}

/** Local sound and haptic feedback. Audio starts only after a user gesture unlocks it. */
export function useGameFeedback({
  enabled, log, view, secondsLeft,
}: {
  enabled: boolean;
  log: readonly LogEntry[];
  view: PlayerView;
  secondsLeft: number | null;
}) {
  const context = useRef<AudioContext | null>(null);
  const unlocked = useRef(false);
  const lastLogId = useRef(log.at(-1)?.id ?? 0);
  const lastTurn = useRef<string | null>(null);
  const lastSecond = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const unlock = () => {
      if (unlocked.current || typeof window === 'undefined') return;
      const AudioContextCtor = window.AudioContext;
      if (!AudioContextCtor) return;
      const audio = context.current ?? new AudioContextCtor();
      context.current = audio;
      void audio.resume().then(() => { unlocked.current = true; }).catch(() => {});
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      lastLogId.current = log.at(-1)?.id ?? 0;
      lastTurn.current = null;
      lastSecond.current = null;
      return;
    }
    const fresh = log.filter((entry) => entry.id > lastLogId.current);
    lastLogId.current = Math.max(lastLogId.current, ...fresh.map((entry) => entry.id), 0);
    for (const entry of fresh) {
      const cue = cueForEntry(entry);
      if (cue && context.current && unlocked.current) playCue(context.current, cue);
      if (entry.text.includes('called Show') || entry.text.includes('won the match')) vibrate(entry.text.includes('Bad Show') ? [45, 35, 45] : 35);
    }
  }, [enabled, log]);

  useEffect(() => {
    if (!enabled) return;
    const active = view.phase === 'AWAITING_ACTION' || view.phase === 'AWAITING_DRAW';
    const key = active ? `${view.roundNumber}:${view.currentPlayerId}` : null;
    if (key && key !== lastTurn.current && view.currentPlayerId === view.you) {
      if (context.current && unlocked.current) playCue(context.current, 'turn');
      vibrate(35);
    }
    lastTurn.current = key;
  }, [enabled, view]);

  useEffect(() => {
    if (!enabled || secondsLeft === null || secondsLeft < 1 || secondsLeft > 5) {
      lastSecond.current = null;
      return;
    }
    if (secondsLeft !== lastSecond.current) {
      lastSecond.current = secondsLeft;
      if (context.current && unlocked.current) playCue(context.current, 'tick');
      if (secondsLeft === 5) vibrate(25);
    }
  }, [enabled, secondsLeft]);
}
