import { describe, expect, it } from 'vitest';
import type { BotLevel } from './BotPlayer';
import { runBotMatch } from './simulation';
import { allCardIds, findViolation, randomTable } from './testing';

/** Two bots, seats swapped on odd seeds so neither level always plays first. */
function duel(a: BotLevel, b: BotLevel, seed: number) {
  const A = { id: 'A', level: a };
  const B = { id: 'B', level: b };
  return runBotMatch({ bots: seed % 2 === 0 ? [A, B] : [B, A], seed });
}

describe('bot-only matches', () => {
  // The full 1,000-match run is `npm run sim -w @least-count/engine`; this is the fast version.
  it('150 random tables (2–8 bots, random levels and settings) all finish with no rule breaks', () => {
    for (let seed = 0; seed < 150; seed++) {
      const { bots, config } = randomTable(seed);
      let deckIds: Set<string> | null = null;
      let round = 0;
      const result = runBotMatch({
        bots,
        config,
        seed,
        onAction: (state) => {
          if (state.round.number !== round) {
            round = state.round.number;
            deckIds = new Set(allCardIds(state));
          }
          const violation = findViolation(state, deckIds!);
          if (violation) throw new Error(`seed ${seed}: ${violation}`);
        },
      });
      expect(result.finished, `seed ${seed} did not finish`).toBe(true);
    }
  }, 60_000);

  it('Hard beats Easy in more than 60% of 2-player matches', () => {
    const n = 100;
    let wins = 0;
    for (let seed = 0; seed < n; seed++) if (duel('hard', 'easy', seed).winnerId === 'A') wins++;
    expect(wins / n).toBeGreaterThan(0.6);
  }, 30_000);

  it('is deterministic for a seed', () => {
    const { bots, config } = randomTable(11);
    const one = runBotMatch({ bots, config, seed: 11 });
    const two = runBotMatch({ bots, config, seed: 11 });
    expect(two.state).toEqual(one.state);
    expect(two.actions).toBe(one.actions);
  });
});
