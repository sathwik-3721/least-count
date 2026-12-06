/**
 * Bot-only simulation: `npm run sim -w @least-count/engine [matches]` (default 1000).
 *
 * 1. Plays random tables (2–8 bots, random levels and host settings), checking every action
 *    for rule violations (lost or duplicated cards, bad turn order, etc.).
 * 2. Plays 2-player duels for each pair of levels and prints win rates.
 * Exits with code 1 if any match breaks a rule or fails to finish.
 */
import { runBotMatch, type BotLevel } from '../src/index';
import { allCardIds, findViolation, randomTable } from '../src/testing';

const matches = Number(process.argv[2] ?? 1000);
const started = performance.now();
let failures = 0;
let totalActions = 0;
let totalRounds = 0;
const playerCounts = new Map<number, number>();

for (let seed = 0; seed < matches; seed++) {
  const { bots, config } = randomTable(seed);
  playerCounts.set(bots.length, (playerCounts.get(bots.length) ?? 0) + 1);

  let deckIds = new Set<string>();
  let round = 0;
  try {
    const result = runBotMatch({
      bots,
      config,
      seed,
      onAction: (state) => {
        if (state.round.number !== round) {
          round = state.round.number;
          deckIds = new Set(allCardIds(state));
        }
        const violation = findViolation(state, deckIds);
        if (violation) throw new Error(violation);
      },
    });
    if (!result.finished) throw new Error(`did not finish in ${result.actions} actions`);
    totalActions += result.actions;
    totalRounds += result.rounds;
  } catch (error) {
    failures++;
    console.error(
      `✗ seed ${seed} (${bots.length} bots, ${JSON.stringify(config)}): ${String(error)}`,
    );
  }
}

const seconds = ((performance.now() - started) / 1000).toFixed(1);
console.log(`\nRandom tables: ${matches - failures}/${matches} finished cleanly in ${seconds}s`);
console.log(
  `  avg ${(totalRounds / matches).toFixed(1)} rounds, ${(totalActions / matches).toFixed(0)} actions per match`,
);
console.log(
  `  tables by player count: ${[...playerCounts]
    .sort(([a], [b]) => a - b)
    .map(([n, c]) => `${n}p×${c}`)
    .join(' ')}`,
);

const DUELS = 300;
console.log(`\n2-player duels (${DUELS} each, seats alternate):`);
const pairs: [BotLevel, BotLevel][] = [
  ['medium', 'easy'],
  ['hard', 'easy'],
  ['hard', 'medium'],
];
for (const [a, b] of pairs) {
  let wins = 0;
  for (let seed = 0; seed < DUELS; seed++) {
    const A = { id: 'A', level: a };
    const B = { id: 'B', level: b };
    if (runBotMatch({ bots: seed % 2 === 0 ? [A, B] : [B, A], seed }).winnerId === 'A') wins++;
  }
  console.log(`  ${a.padEnd(6)} beats ${b.padEnd(6)} ${((100 * wins) / DUELS).toFixed(1)}%`);
}

process.exitCode = failures > 0 ? 1 : 0;
