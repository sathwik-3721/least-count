import {
  BOT_LEVELS,
  DEFAULT_RULES,
  getPlayerView,
  resolveRuleConfig,
  type BotLevel,
} from '@least-count/engine';
import { AVATAR_COUNT } from '@least-count/protocol';
import { CARD_BACKS, type CardBackStyle } from '../ui/cardBackStyle';
import { HUMAN_ID, type SoloGame, type SoloSetup } from './solo';
import { TIP_IDS, type TipId } from './view';

/**
 * Saved between visits (localStorage): the last solo setup and personal preferences.
 * Saved for this tab only (sessionStorage): the solo match in progress, so a refresh resumes it.
 */

const SETUP_KEY = 'lc.soloSetup.v1';
const PREFS_KEY = 'lc.prefs.v1';
const SOLO_MATCH_KEY = 'lc.soloMatch.v1';

export type TableTheme = 'felt' | 'vip';
export const TABLE_THEMES: readonly TableTheme[] = ['felt', 'vip'];

/** How the table should be held: whichever way the device is (auto), or always one way. */
export type TableOrientation = 'auto' | 'portrait' | 'landscape';
export const TABLE_ORIENTATIONS: readonly TableOrientation[] = ['auto', 'portrait', 'landscape'];

export interface Prefs {
  readonly fourColor: boolean;
  /** Classic Felt (green cloth) or VIP Lounge (charcoal cloth, gold rail). */
  readonly tableTheme: TableTheme;
  /** Online: hide other players' emoji reactions (your own still show). */
  readonly muteReactions: boolean;
  /** Game sounds and vibration. On unless turned off. */
  readonly sound: boolean;
  /** On your turn, tick the cards in your hand that match the pile (they skip the draw). */
  readonly matchMarks: boolean;
  /** Locks the screen this way at the table where the browser allows it, or asks to turn. */
  readonly orientation: TableOrientation;
  /** Your avatar, 0 to AVATAR_COUNT - 1, in solo and online play. */
  readonly avatar: number;
  /** First-game tips already shown on this device. */
  readonly tipsSeen: readonly TipId[];
  /** The design on the back of every card. */
  readonly cardBack: CardBackStyle;
}

export const DEFAULT_SETUP: SoloSetup = {
  name: '',
  bots: ['medium', 'medium', 'medium'],
  config: DEFAULT_RULES,
};

export const DEFAULT_PREFS: Prefs = {
  fourColor: false,
  tableTheme: 'felt',
  muteReactions: false,
  sound: true,
  matchMarks: true,
  orientation: 'auto',
  avatar: 0,
  cardBack: 'emerald',
  tipsSeen: [],
};

type Store = 'local' | 'session';

function storage(store: Store): Storage {
  return store === 'local' ? localStorage : sessionStorage;
}

function read(key: string, store: Store = 'local'): unknown {
  try {
    const raw = storage(store).getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown, store: Store = 'local') {
  try {
    storage(store).setItem(key, JSON.stringify(value));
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

export function parsePrefs(data: unknown): Prefs {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  return {
    fourColor: d.fourColor === true,
    tableTheme: TABLE_THEMES.includes(d.tableTheme as TableTheme)
      ? (d.tableTheme as TableTheme)
      : DEFAULT_PREFS.tableTheme,
    muteReactions: d.muteReactions === true,
    sound: d.sound !== false,
    matchMarks: d.matchMarks !== false,
    orientation: TABLE_ORIENTATIONS.includes(d.orientation as TableOrientation)
      ? (d.orientation as TableOrientation)
      : DEFAULT_PREFS.orientation,
    avatar:
      Number.isInteger(d.avatar) && (d.avatar as number) >= 0 && (d.avatar as number) < AVATAR_COUNT
        ? (d.avatar as number)
        : DEFAULT_PREFS.avatar,
    cardBack: CARD_BACKS.includes(d.cardBack as CardBackStyle)
      ? (d.cardBack as CardBackStyle)
      : DEFAULT_PREFS.cardBack,
    tipsSeen: Array.isArray(d.tipsSeen)
      ? TIP_IDS.filter((t) => (d.tipsSeen as unknown[]).includes(t))
      : [],
  };
}

export const loadPrefs = () => parsePrefs(read(PREFS_KEY));
export const savePrefs = (prefs: Prefs) => write(PREFS_KEY, prefs);

/**
 * A saved solo match, or null if it's missing or doesn't look like one. The data only ever
 * comes from this tab's own saves, so the check is a sanity check (old versions, a broken save),
 * not a defence: a player who edits it only changes their own game.
 */
export function parseSoloMatch(data: unknown): SoloGame | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  // v2: the RNG state became four words (issue #42); older saves can't be resumed.
  if (d.v !== 2 || !d.game || typeof d.game !== 'object') return null;
  let game = d.game as SoloGame;
  const ok =
    typeof game.turnStartedAt === 'number' &&
    Array.isArray(game.log) &&
    typeof game.bots === 'object' &&
    game.bots !== null &&
    'botRng' in game &&
    typeof game.state === 'object' &&
    game.state !== null &&
    Array.isArray(game.state.players) &&
    typeof game.state.round === 'object' &&
    game.state.players.some((p) => p.id === HUMAN_ID);
  if (!ok) return null;
  // Saves from before the score history: it starts from here.
  if (!Array.isArray(game.state.roundHistory)) {
    game = { ...game, state: { ...game.state, roundHistory: [] } };
  }
  try {
    getPlayerView(game.state, HUMAN_ID);
  } catch {
    return null;
  }
  // Settings may have changed shape since the save: re-validate the setup like a fresh load.
  return {
    ...game,
    setup: parseSetup(game.setup),
    // Saves from before hints existed.
    hintsUsed: typeof game.hintsUsed === 'number' ? game.hintsUsed : 0,
  };
}

export const loadSoloMatch = () => parseSoloMatch(read(SOLO_MATCH_KEY, 'session'));
export const saveSoloMatch = (game: SoloGame) => write(SOLO_MATCH_KEY, { v: 2, game }, 'session');
export function clearSoloMatch() {
  try {
    sessionStorage.removeItem(SOLO_MATCH_KEY);
  } catch {
    // Nothing saved.
  }
}
