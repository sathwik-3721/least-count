/**
 * Seeded pseudo-random numbers (sfc32). The state is four uint32s stored in GameState, so a game
 * can be replayed exactly from its seed and action list. 128 bits of state means a player can't
 * recover the deck by trying every seed against the cards they see (32 bits could be).
 * Every function is pure: it returns the value together with the next state.
 */
export type RngState = readonly [number, number, number, number];

/**
 * Turns a seed into a valid RNG state. Four words (e.g. from crypto.getRandomValues) are used as
 * they are; a single number is spread over four words, which is fine for tests and simulations
 * but only gives 32 bits of entropy.
 */
export function seedRng(seed: number | readonly number[]): RngState {
  const words = typeof seed === 'number' ? [seed] : seed;
  if (words.length < 1 || words.length > 4 || !words.every(Number.isFinite)) {
    throw new RangeError(`Seed must be 1 to 4 finite numbers, got ${String(seed)}`);
  }
  let state = spread(words.map((w) => Math.trunc(w) >>> 0));
  // Mix the seed in before the first value is used.
  for (let i = 0; i < 12; i++) state = nextRandom(state)[1];
  return state;
}

/** Fills four words from up to four, with splitmix32 so nearby seeds give unrelated states. */
function spread(words: number[]): RngState {
  if (words.length === 4) return words as unknown as RngState;
  let s = words.reduce((acc, w) => Math.imul(acc ^ w, 0x9e3779b1) >>> 0, words.length);
  const next = () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
  return [next(), next(), next(), next()];
}

/** Returns a float in [0, 1) and the next state. */
export function nextRandom([a, b, c, d]: RngState): [number, RngState] {
  const t = (((a + b) | 0) + d) | 0;
  const nc = (c << 21) | (c >>> 11);
  return [
    (t >>> 0) / 4294967296,
    [(b ^ (b >>> 9)) >>> 0, (c + (c << 3)) >>> 0, (nc + t) >>> 0, (d + 1) >>> 0],
  ];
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
