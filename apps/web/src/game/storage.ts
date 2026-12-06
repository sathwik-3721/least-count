import { BOT_LEVELS, DEFAULT_RULES, resolveRuleConfig, type BotLevel } from '@least-count/engine';
import type { SoloSetup } from './solo';

/** Saved between visits: the last solo setup and personal preferences. */

const SETUP_KEY = 'lc.soloSetup.v1';
const PREFS_KEY = 'lc.prefs.v1';

export interface Prefs {
  readonly fourColor: boolean;
}

export const DEFAULT_SETUP: SoloSetup = {
  name: '',
  bots: ['medium', 'medium', 'medium'],
  config: DEFAULT_RULES,
};

export const DEFAULT_PREFS: Prefs = { fourColor: false };

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full storage: settings just won't persist.
  }
}

/** Validates everything, since localStorage can hold anything (old versions, hand edits). */
export function parseSetup(data: unknown): SoloSetup {
  if (!data || typeof data !== 'object') return DEFAULT_SETUP;
  const d = data as Record<string, unknown>;
  const name = typeof d.name === 'string' ? d.name.slice(0, 20) : '';
  const bots =
    Array.isArray(d.bots) &&
    d.bots.length >= 1 &&
    d.bots.length <= 7 &&
    d.bots.every((b) => BOT_LEVELS.includes(b as BotLevel))
      ? (d.bots as BotLevel[])
      : DEFAULT_SETUP.bots;
  let config = DEFAULT_RULES;
  try {
    config = resolveRuleConfig(d.config as Partial<typeof DEFAULT_RULES>);
  } catch {
    // Keep the defaults.
  }
  return { name, bots, config };
}

export const loadSetup = () => parseSetup(read(SETUP_KEY));
export const saveSetup = (setup: SoloSetup) => write(SETUP_KEY, setup);

export function loadPrefs(): Prefs {
  const d = read(PREFS_KEY) as Partial<Prefs> | null;
  return { fourColor: d?.fourColor === true };
}
export const savePrefs = (prefs: Prefs) => write(PREFS_KEY, prefs);
