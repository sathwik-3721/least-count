import { describe, expect, it } from 'vitest';
import type { LogEntry } from '@least-count/protocol';
import { cueFor } from './sound';

const entry = (actorId: string | null, cue?: LogEntry['cue']): LogEntry => ({
  id: 1,
  tone: 'neutral',
  actorId,
  text: '',
  ...(cue ? { cue } : {}),
});

describe('cueFor', () => {
  it("plays every player's moves, but only your own match win", () => {
    expect(cueFor(entry('bot1', 'drop'), 'you')).toBe('drop');
    expect(cueFor(entry('bot1', 'badShow'), 'you')).toBe('badShow');
    expect(cueFor(entry('you', 'win'), 'you')).toBe('win');
    expect(cueFor(entry('bot1', 'win'), 'you')).toBeNull();
  });

  it('stays quiet for entries without a cue', () => {
    expect(cueFor(entry(null), 'you')).toBeNull();
  });
});
