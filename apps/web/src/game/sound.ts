import type { PlayerId } from '@least-count/engine';
import type { LogCue, LogEntry } from '@least-count/protocol';

/**
 * Game sounds, made with the Web Audio API (no audio files, so they work offline), and phone
 * vibration. Browsers only allow audio after a user gesture: `unlockAudio` runs on taps and keys.
 */

export type Cue = LogCue | 'turn' | 'tick';

/** The sound a new log entry plays for this reader, or null. Someone else's win stays quiet. */
export function cueFor(entry: LogEntry, you: PlayerId): Cue | null {
  if (!entry.cue) return null;
  if (entry.cue === 'win' && entry.actorId !== you) return null;
  return entry.cue;
}

/** Each cue: its notes (Hz), how long each rings (s), the gap between notes (s) and the wave. */
const SOUNDS: Record<Cue, { notes: number[]; length: number; gap: number; wave: OscillatorType }> =
  {
    drop: { notes: [300], length: 0.08, gap: 0, wave: 'triangle' },
    draw: { notes: [440], length: 0.1, gap: 0, wave: 'sine' },
    match: { notes: [523, 784], length: 0.1, gap: 0.07, wave: 'sine' },
    show: { notes: [523, 659, 784], length: 0.16, gap: 0.1, wave: 'sine' },
    badShow: { notes: [330, 247], length: 0.2, gap: 0.12, wave: 'triangle' },
    turn: { notes: [660, 880], length: 0.12, gap: 0.08, wave: 'sine' },
    tick: { notes: [1000], length: 0.05, gap: 0, wave: 'square' },
    win: { notes: [523, 659, 784, 1047], length: 0.2, gap: 0.11, wave: 'sine' },
  };

/** Quiet by default: the loudest a note gets. */
const VOLUME = 0.06;

// One context for the whole page, so moving between screens never piles up contexts.
let context: AudioContext | null = null;

/** Creates or wakes the audio context. Call it from a user gesture. */
export function unlockAudio() {
  if (typeof AudioContext === 'undefined') return;
  context ??= new AudioContext();
  // iOS suspends the context when the app goes to the background; the next tap wakes it.
  if (context.state !== 'running') context.resume().catch(() => {});
}

export function playCue(cue: Cue) {
  if (!context || context.state !== 'running') return;
  const { notes, length, gap, wave } = SOUNDS[cue];
  const start = context.currentTime;
  notes.forEach((frequency, i) => {
    const at = start + i * gap;
    const osc = context!.createOscillator();
    const gain = context!.createGain();
    osc.type = wave;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(VOLUME, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(context!.destination);
    osc.start(at);
    osc.stop(at + length + 0.02);
  });
}

/** Vibrates where the browser supports it (Android Chrome; not iOS). */
export function vibrate(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(pattern);
  }
}
