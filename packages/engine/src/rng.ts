/**
 * Seeded pseudo-random numbers (mulberry32). The state is a single uint32 stored in GameState,
 * so a game can be replayed exactly from its seed and action list.
 * Every function is pure: it returns the value together with the next state.
 */
export type RngState = number;

/** Turns any integer seed into a valid RNG state. */
export function seedRng(seed: number): RngState {
  if (!Number.isFinite(seed)) throw new RangeError(`Seed must be a finite number, got ${seed}`);
  return Math.trunc(seed) >>> 0;
}

/** Returns a float in [0, 1) and the next state. */
export function nextRandom(state: RngState): [number, RngState] {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

/** Returns an integer in [0, maxExclusive) and the next state. */
export function randomInt(state: RngState, maxExclusive: number): [number, RngState] {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError(`maxExclusive must be a positive integer, got ${maxExclusive}`);
  }
  const [value, next] = nextRandom(state);
  return [Math.floor(value * maxExclusive), next];
}

/** Fisher–Yates shuffle. Returns a new array; the input is not changed. */
export function shuffle<T>(items: readonly T[], state: RngState): [T[], RngState] {
  const result = [...items];
  let rng = state;
  for (let i = result.length - 1; i > 0; i--) {
    let j: number;
    [j, rng] = randomInt(rng, i + 1);
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return [result, rng];
}
