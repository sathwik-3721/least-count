import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createMatch,
  DEFAULT_RULES,
  type Action,
  type GameState,
} from '@least-count/engine';
import {
  appendLog,
  AVATAR_COUNT,
  freeAvatar,
  cleanName,
  describeAction,
  formatLogEntry,
  isValidRoomCode,
  LOG_LIMIT,
  logFor,
  normalizeRoomCode,
  ROOM_CODE_ALPHABET,
  type LogEntry,
} from './index';

describe('room codes', () => {
  it('leaves out characters that are easy to misread', () => {
    for (const c of '0O1IL') expect(ROOM_CODE_ALPHABET).not.toContain(c);
  });

  it('normalizes typed codes', () => {
    expect(normalizeRoomCode(' ab c-d2 ')).toBe('ABCD2');
    expect(isValidRoomCode('ABCD2')).toBe(true);
    expect(isValidRoomCode('ABCD')).toBe(false);
    expect(isValidRoomCode('ABCD0')).toBe(false);
  });

  it('cleans names', () => {
    expect(cleanName('  Asha   Rani ')).toBe('Asha Rani');
    expect(cleanName('x'.repeat(40))).toHaveLength(20);
  });
});

function play(state: GameState, action: Action) {
  const result = applyAction(state, action);
  if (!result.ok) throw new Error(result.error.message);
  return result.state;
}

describe('move log', () => {
  const start = createMatch({
    players: [
      { id: 'a', name: 'Asha' },
      { id: 'b', name: 'Ravi' },
    ],
    seed: 7,
  });
  const names = (id: string) => (id === 'a' ? 'Asha' : 'Ravi');

  it('writes sentences each reader sees in their own words', () => {
    const card = start.players[0]!.hand[0]!;
    const dropped = play(start, { type: 'DROP', playerId: 'a', cardIds: [card.id] });
    const [entry] = appendLog(
      [],
      describeAction(start, { type: 'DROP', playerId: 'a', cardIds: [card.id] }, dropped),
    );
    expect(formatLogEntry(entry!, 'a', names)).toMatch(/^You dropped /);
    expect(formatLogEntry(entry!, 'b', names)).toMatch(/^Asha dropped /);
    expect(entry!.cue).toBe(entry!.tone === 'match' ? 'match' : 'drop');
  });

  it('tags a Show with its sound cue, Good or Bad', () => {
    const anyShow = createMatch({
      players: [
        { id: 'a', name: 'Asha' },
        { id: 'b', name: 'Ravi' },
      ],
      config: { ...DEFAULT_RULES, showLimit: 'any' },
      seed: 7,
    });
    const show: Action = { type: 'SHOW', playerId: 'a' };
    const [entry] = describeAction(anyShow, show, play(anyShow, show));
    expect(entry!.cue).toBe(entry!.tone === 'show' ? 'show' : 'badShow');
  });

  it('logs a tied Show without the total or who tied', () => {
    const [a, b] = start.players;
    const tied: GameState = {
      ...start,
      config: { ...DEFAULT_RULES, showLimit: 'any', tiedShowContinues: true },
      players: [a!, { ...b!, hand: a!.hand }],
    };
    const show: Action = { type: 'SHOW', playerId: 'a' };
    const log = appendLog([], describeAction(tied, show, play(tied, show)));
    expect(log.map((e) => formatLogEntry(e, 'b', names))).toEqual([
      "Asha called Show: it's a tie, play continues",
    ]);
  });

  it('shows a drawn card only to the player who drew it', () => {
    const card = start.players[0]!.hand[0]!;
    const dropped = play(start, { type: 'DROP', playerId: 'a', cardIds: [card.id] });
    const draw: Action = { type: 'DRAW', playerId: 'a', source: 'closed' };
    const log = appendLog([], describeAction(dropped, draw, play(dropped, draw)));

    const mine = logFor(log, 'a');
    const theirs = logFor(log, 'b');
    expect(formatLogEntry(mine[0]!, 'a', names)).toMatch(
      /^You drew [AJQK2-9]|^You drew 10|^You drew Joker/,
    );
    expect(theirs[0]).not.toHaveProperty('privateText');
    expect(theirs[0]!.cue).toBe('draw');
    expect(formatLogEntry(theirs[0]!, 'b', names)).toBe('Asha drew from the closed pile');
  });

  it('keeps only the newest entries', () => {
    let log: LogEntry[] = [];
    for (let i = 0; i < LOG_LIMIT + 10; i++) {
      log = appendLog(log, [{ actorId: null, tone: 'neutral', text: `e${i}` }]);
    }
    expect(log).toHaveLength(LOG_LIMIT);
    expect(log.at(-1)!.text).toBe(`e${LOG_LIMIT + 9}`);
    expect(log.at(-1)!.id).toBe(LOG_LIMIT + 10);
  });
});

describe('freeAvatar', () => {
  it('gives the lowest avatar nobody has, and wraps once all are taken', () => {
    expect(freeAvatar([])).toBe(0);
    expect(freeAvatar([0, 2, 1, 4])).toBe(3);
    const all = Array.from({ length: AVATAR_COUNT }, (_, i) => i);
    expect(freeAvatar(all)).toBe(0);
  });
});
