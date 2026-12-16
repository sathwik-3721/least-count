import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES } from '@least-count/engine';
import { applySoloAction, HUMAN_ID, startSoloGame } from './solo';
import { DEFAULT_PREFS, parsePrefs, parseSoloMatch } from './storage';

/** What sessionStorage would hand back: the save, through JSON. */
const throughJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

describe('parsePrefs', () => {
  it('defaults to Classic Felt and the two-color deck', () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs({ fourColor: true })).toEqual({
      fourColor: true,
      tableTheme: 'felt',
      muteReactions: false,
      sound: true,
      matchMarks: true,
      orientation: 'auto',
      avatar: 0,
      cardBack: 'emerald',
      tipsSeen: [],
    });
  });

  it('keeps a valid avatar and card back, and drops anything else', () => {
    expect(parsePrefs({ avatar: 11, cardBack: 'burgundy' })).toMatchObject({
      avatar: 11,
      cardBack: 'burgundy',
    });
    for (const avatar of [12, -1, 2.5, '3', null]) expect(parsePrefs({ avatar }).avatar).toBe(0);
    expect(parsePrefs({ cardBack: 'neon' }).cardBack).toBe('emerald');
  });

  it('keeps sound on unless it was turned off', () => {
    expect(parsePrefs({}).sound).toBe(true);
    expect(parsePrefs({ sound: false }).sound).toBe(false);
    expect(parsePrefs({ sound: 'off' }).sound).toBe(true);
  });

  it('keeps the matching-card marks on unless they were turned off', () => {
    expect(parsePrefs({}).matchMarks).toBe(true);
    expect(parsePrefs({ matchMarks: false }).matchMarks).toBe(false);
    expect(parsePrefs({ matchMarks: 'no' }).matchMarks).toBe(true);
  });

  it("keeps the reactions mute, off unless it's exactly true", () => {
    expect(parsePrefs({ muteReactions: true }).muteReactions).toBe(true);
    expect(parsePrefs({ muteReactions: 'yes' }).muteReactions).toBe(false);
  });

  it('keeps the tips already seen, and drops anything else', () => {
    expect(parsePrefs({ tipsSeen: ['draw', 'nope', 3] }).tipsSeen).toEqual(['draw']);
    expect(parsePrefs({ tipsSeen: 'draw' }).tipsSeen).toEqual([]);
  });

  it('keeps a valid table theme and drops anything else', () => {
    expect(parsePrefs({ tableTheme: 'vip' }).tableTheme).toBe('vip');
    expect(parsePrefs({ tableTheme: 'neon' }).tableTheme).toBe('felt');
  });

  it('keeps a valid table orientation and falls back to auto', () => {
    expect(parsePrefs({ orientation: 'landscape' }).orientation).toBe('landscape');
    expect(parsePrefs({ orientation: 'portrait' }).orientation).toBe('portrait');
    expect(parsePrefs({ orientation: 'sideways' }).orientation).toBe('auto');
  });
});

describe('parseSoloMatch', () => {
  const setup = { name: 'Asha', bots: ['medium', 'hard'] as const, config: DEFAULT_RULES };

  it('round-trips a match in progress, so a refresh carries on where it was', () => {
    const start = startSoloGame({ ...setup, bots: [...setup.bots] }, 7, 1000);
    const card = start.state.players.find((p) => p.id === HUMAN_ID)!.hand[0]!;
    const moved = applySoloAction(
      start,
      { type: 'DROP', playerId: HUMAN_ID, cardIds: [card.id] },
      2000,
    );
    if (!moved.ok) throw new Error(moved.error.message);

    const restored = parseSoloMatch(throughJson({ v: 2, game: moved.game }));
    expect(restored).toEqual(moved.game);
  });

  it('resumes a save from before the score history with an empty one', () => {
    const game = startSoloGame({ ...setup, bots: [...setup.bots] }, 7, 1000);
    const { roundHistory: _, ...oldState } = game.state;
    const restored = parseSoloMatch(throughJson({ v: 2, game: { ...game, state: oldState } }));
    expect(restored?.state.roundHistory).toEqual([]);
  });

  it('resumes a save from before hints existed with no hints used', () => {
    const { hintsUsed: _, ...old } = startSoloGame({ ...setup, bots: [...setup.bots] }, 7, 1000);
    expect(parseSoloMatch(throughJson({ v: 2, game: old }))?.hintsUsed).toBe(0);
  });

  it('rejects anything that is not a save from this version', () => {
    const game = startSoloGame({ ...setup, bots: [...setup.bots] }, 7, 1000);
    expect(parseSoloMatch(null)).toBeNull();
    expect(parseSoloMatch('nope')).toBeNull();
    expect(parseSoloMatch({ v: 1, game })).toBeNull();
    expect(parseSoloMatch({ v: 2, game: { ...game, state: null } })).toBeNull();
    expect(parseSoloMatch({ v: 2, game: { ...game, log: 'x' } })).toBeNull();
    const noHuman = { ...game.state, players: game.state.players.filter((p) => p.id !== HUMAN_ID) };
    expect(parseSoloMatch({ v: 2, game: { ...game, state: noHuman } })).toBeNull();
  });
});
