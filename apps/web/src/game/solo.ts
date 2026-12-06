/**
 * Solo mode: one human against bots, run entirely in the browser.
 *
 * This file is pure (no React, no timers, no Date.now) so the whole flow can be tested by
 * playing matches in a loop. `useSoloGame` adds the timing on top: bot "thinking" delays, the
 * turn timer and the next-round countdown.
 */
import {
  applyAction,
  cardLabel,
  chooseBotAction,
  createMatch,
  getPlayer,
  getPlayerView,
  seedRng,
  type Action,
  type BotLevel,
  type Card,
  type EngineError,
  type GameState,
  type PlayerId,
  type RngState,
  type RuleConfig,
} from '@least-count/engine';

export const HUMAN_ID = 'you';

/** Bot seat names, in seat order. */
export const BOT_NAMES = ['Ravi', 'Lakshmi', 'Srinu', 'Padma', 'Venkat', 'Anjali', 'Kiran'];

export interface SoloSetup {
  readonly name: string;
  /** One entry per bot seat, 1–7 bots. */
  readonly bots: readonly BotLevel[];
  readonly config: RuleConfig;
}

export type LogTone = 'neutral' | 'match' | 'show' | 'danger' | 'round';

export interface LogEntry {
  readonly id: number;
  readonly text: string;
  readonly tone: LogTone;
}

export interface SoloGame {
  readonly setup: SoloSetup;
  readonly state: GameState;
  readonly bots: Readonly<Record<PlayerId, BotLevel>>;
  readonly botRng: RngState;
  /** Newest last, capped at LOG_LIMIT. */
  readonly log: readonly LogEntry[];
  /**
   * When the current turn (or the round-end pause) began, in ms. Drives the turn timer and the
   * next-round countdown. Dropping doesn't restart it: the timer covers the whole turn.
   */
  readonly turnStartedAt: number;
}

const LOG_LIMIT = 60;

export function startSoloGame(setup: SoloSetup, seed: number, now: number): SoloGame {
  const bots: Record<PlayerId, BotLevel> = {};
  const players = [{ id: HUMAN_ID, name: setup.name.trim() || 'You' }];
  setup.bots.forEach((level, i) => {
    const id = `bot${i + 1}`;
    bots[id] = level;
    players.push({ id, name: BOT_NAMES[i] ?? `Bot ${i + 1}` });
  });
  // The dealer defaults to the last seat, so the human plays first.
  const state = createMatch({ players, config: setup.config, seed });
  return {
    setup,
    state,
    bots,
    botRng: seedRng(seed ^ 0x2545f491),
    log: [{ id: 0, text: roundDealtText(state), tone: 'round' }],
    turnStartedAt: now,
  };
}

export type SoloResult = { ok: true; game: SoloGame } | { ok: false; error: EngineError };

/** Applies one action (from the human, a bot, or the timer) and logs what happened. */
export function applySoloAction(game: SoloGame, action: Action, now: number): SoloResult {
  const result = applyAction(game.state, action);
  if (!result.ok) return result;
  const before = game.state;
  const after = result.state;
  const lastId = game.log.at(-1)?.id ?? 0;
  const entries = describeAction(before, action, after).map((e, i) => ({
    ...e,
    id: lastId + i + 1,
  }));
  return {
    ok: true,
    game: {
      ...game,
      state: after,
      log: [...game.log, ...entries].slice(-LOG_LIMIT),
      turnStartedAt: turnKey(before) === turnKey(after) ? game.turnStartedAt : now,
    },
  };
}

/** Changes whenever a new turn starts or the round ends. */
function turnKey(state: GameState): string {
  return `${state.round.number}:${state.round.turnNumber}:${state.phase === 'ROUND_END' || state.phase === 'MATCH_END' ? state.phase : 'play'}`;
}

export interface BotStep {
  readonly playerId: PlayerId;
  readonly action: Action;
  /** The game with the bot's RNG advanced (the action is not applied yet). */
  readonly game: SoloGame;
}

/**
 * The next thing a bot wants to do, or null if it's the human's move (or nobody's).
 * At ROUND_END this is a bot re-entering; NEXT_ROUND itself is left to the human or the countdown.
 */
export function nextBotStep(game: SoloGame): BotStep | null {
  const { state } = game;
  const candidates =
    state.phase === 'ROUND_END'
      ? Object.keys(game.bots)
      : state.currentPlayerId && game.bots[state.currentPlayerId]
        ? [state.currentPlayerId]
        : [];
  for (const playerId of candidates) {
    const decision = chooseBotAction(
      getPlayerView(state, playerId),
      game.bots[playerId]!,
      game.botRng,
    );
    if (decision) {
      return { playerId, action: decision.action, game: { ...game, botRng: decision.rng } };
    }
  }
  return null;
}

/** Applies every pending bot step, then NEXT_ROUND. Used by the "Next round" button. */
export function startNextRound(game: SoloGame, now: number): SoloGame {
  let current = settleBots(game, now);
  if (current.state.phase !== 'ROUND_END') return current;
  const result = applySoloAction(current, { type: 'NEXT_ROUND' }, now);
  if (result.ok) current = result.game;
  return current;
}

/** Plays bot steps until it's the human's move, the round ends, or the match ends. */
export function settleBots(game: SoloGame, now: number, limit = 10_000): SoloGame {
  let current = game;
  for (let i = 0; i < limit; i++) {
    const step = nextBotStep(current);
    if (!step) break;
    const result = applySoloAction(step.game, step.action, now);
    if (!result.ok)
      throw new Error(`Bot ${step.playerId} made an illegal move: ${result.error.message}`);
    current = result.game;
  }
  return current;
}

/**
 * For a human who is out: plays the rest of the match instantly.
 * Rounds advance automatically; the human never gets a re-entry choice here.
 */
export function finishMatchInstantly(game: SoloGame, now: number): SoloGame {
  let current = game;
  for (let i = 0; i < 2_000 && current.state.phase !== 'MATCH_END'; i++) {
    current = settleBots(current, now);
    if (current.state.phase === 'ROUND_END') current = startNextRound(current, now);
    else if (current.state.phase !== 'MATCH_END' && !nextBotStep(current)) break;
  }
  return current;
}

/** How long a bot "thinks" before this action, in ms. */
export function botDelay(game: SoloGame, action: Action): number {
  const humanOut = getPlayer(game.state, HUMAN_ID).status === 'eliminated';
  const base = action.type === 'DRAW' ? 650 : action.type === 'REENTER' ? 500 : 1000;
  return humanOut ? Math.round(base * 0.4) : base;
}

export function isHumanOut(game: SoloGame): boolean {
  const view = getPlayerView(game.state, HUMAN_ID);
  return view.players.find((p) => p.id === HUMAN_ID)!.status === 'eliminated' && !view.canReenter;
}

// ---------------------------------------------------------------------------
// Log text

function nameOf(state: GameState, id: PlayerId): string {
  return id === HUMAN_ID ? 'You' : getPlayer(state, id).name;
}

function labels(cards: readonly Card[]): string {
  return cards.map(cardLabel).join(' ');
}

function roundDealtText(state: GameState): string {
  return `Round ${state.round.number} dealt. Open Joker: ${cardLabel(state.round.openJoker)}`;
}

function describeAction(
  before: GameState,
  action: Action,
  after: GameState,
): Omit<LogEntry, 'id'>[] {
  const entries: Omit<LogEntry, 'id'>[] = [];
  const add = (text: string, tone: LogTone = 'neutral') => entries.push({ text, tone });

  switch (action.type) {
    case 'SHOW':
      add(...showText(after, action.playerId));
      break;
    case 'TIMEOUT':
      add(`${nameOf(before, action.playerId)} ran out of time`, 'danger');
      // A timeout on an empty hand is a Show.
      if (after.phase === 'ROUND_END' || after.phase === 'MATCH_END') {
        add(...showText(after, action.playerId));
      }
      break;
    case 'DROP': {
      const hand = getPlayer(before, action.playerId).hand;
      const dropped = hand.filter((c) => action.cardIds.includes(c.id));
      const matched = after.phase !== 'AWAITING_DRAW';
      add(
        `${nameOf(before, action.playerId)} dropped ${labels(dropped)}${matched ? ': a match, no draw' : ''}`,
        matched ? 'match' : 'neutral',
      );
      break;
    }
    case 'DRAW': {
      const who = nameOf(before, action.playerId);
      if (action.source === 'open') {
        const card = before.round.openPile
          .flatMap((g) => g.cards)
          .find((c) => c.id === action.cardId);
        add(`${who} took ${card ? cardLabel(card) : 'a card'} from the open pile`);
      } else if (action.playerId === HUMAN_ID) {
        const drawn = getPlayer(after, HUMAN_ID).hand.at(-1);
        add(`You drew ${drawn ? cardLabel(drawn) : 'a card'}`);
      } else {
        add(`${who} drew from the closed pile`);
      }
      break;
    }
    case 'REENTER':
      add(
        `${nameOf(before, action.playerId)} re-entered at ${getPlayer(after, action.playerId).score}`,
        'round',
      );
      break;
    case 'NEXT_ROUND':
      if (after.phase !== 'MATCH_END') add(roundDealtText(after), 'round');
      break;
  }

  // A drop or draw that empties the closed pile triggers a reshuffle at the end of the turn.
  if (
    (action.type === 'DROP' || action.type === 'DRAW' || action.type === 'TIMEOUT') &&
    after.round.number === before.round.number &&
    after.round.closedPile.length > before.round.closedPile.length
  ) {
    add('The open pile was shuffled into a new closed pile');
  }

  if (after.lastRoundResult !== before.lastRoundResult && after.lastRoundResult) {
    for (const p of after.lastRoundResult.players) {
      if (p.eliminated) {
        add(
          p.playerId === HUMAN_ID
            ? `You're out with ${p.scoreAfter}`
            : `${nameOf(after, p.playerId)} is out with ${p.scoreAfter}`,
          'danger',
        );
      }
    }
  }
  if (after.phase === 'MATCH_END' && before.phase !== 'MATCH_END' && after.winnerId) {
    add(
      after.winnerId === HUMAN_ID
        ? 'You win the match!'
        : `${nameOf(after, after.winnerId)} wins the match`,
      'show',
    );
  }
  return entries;
}

function showText(after: GameState, callerId: PlayerId): [string, LogTone] {
  const result = after.lastRoundResult!;
  const who = nameOf(after, callerId);
  const caller = result.players.find((p) => p.playerId === callerId)!;
  return result.outcome === 'good'
    ? [`${who} called Show with ${caller.handTotal}: Good Show`, 'show']
    : [`${who} called Show with ${caller.handTotal}: Bad Show, +${caller.points}`, 'danger'];
}
