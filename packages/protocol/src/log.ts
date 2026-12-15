import {
  cardLabel,
  getPlayer,
  type Action,
  type Card,
  type GameState,
  type PlayerId,
} from '@least-count/engine';

/**
 * The move log, shared by solo play and the server.
 *
 * Entries are written once, without knowing who will read them: `actorId` is the subject and
 * `text` the rest of the sentence ("dropped 7♠"), so each reader sees "You dropped 7♠" or
 * "Ravi dropped 7♠". Only `formatLogEntry` turns that into display text.
 */

export type LogTone = 'neutral' | 'match' | 'show' | 'danger' | 'round';

/** What kind of moment an entry is, for sounds. Set where the entry is written, never parsed from text. */
export type LogCue = 'drop' | 'match' | 'draw' | 'show' | 'badShow' | 'win';

export interface LogEntry {
  readonly id: number;
  readonly tone: LogTone;
  /** The player the sentence is about, or null for table events ("Round 2 dealt"). */
  readonly actorId: PlayerId | null;
  /** The sentence after the subject, or the whole sentence when `actorId` is null. */
  readonly text: string;
  /**
   * A version only the actor may see (the card they drew). The server strips it from every
   * other player's copy of the log.
   */
  readonly privateText?: string;
  readonly cue?: LogCue;
}

export type NewLogEntry = Omit<LogEntry, 'id'>;

export const LOG_LIMIT = 60;

/** Appends entries with fresh ids and keeps the newest LOG_LIMIT. */
export function appendLog(log: readonly LogEntry[], entries: readonly NewLogEntry[]): LogEntry[] {
  const lastId = log.at(-1)?.id ?? 0;
  return [...log, ...entries.map((e, i) => ({ ...e, id: lastId + i + 1 }))].slice(-LOG_LIMIT);
}

/** Removes text meant only for someone else. */
export function logFor(log: readonly LogEntry[], viewerId: PlayerId): LogEntry[] {
  return log.map(({ privateText, ...entry }) =>
    privateText !== undefined && entry.actorId === viewerId ? { ...entry, privateText } : entry,
  );
}

/** Display text for one reader. */
export function formatLogEntry(
  entry: LogEntry,
  viewerId: PlayerId,
  nameOf: (id: PlayerId) => string,
): string {
  if (entry.actorId === null) return entry.text;
  const you = entry.actorId === viewerId;
  return `${you ? 'You' : nameOf(entry.actorId)} ${(you && entry.privateText) || entry.text}`;
}

function labels(cards: readonly Card[]): string {
  return cards.map(cardLabel).join(' ');
}

export function roundDealtEntry(state: GameState): NewLogEntry {
  return {
    tone: 'round',
    actorId: null,
    text: `Round ${state.round.number} dealt. Open Joker: ${cardLabel(state.round.openJoker)}`,
  };
}

/** What an action did, as log entries. `before` and `after` are the states around it. */
export function describeAction(before: GameState, action: Action, after: GameState): NewLogEntry[] {
  const entries: NewLogEntry[] = [];
  const add = (actorId: PlayerId | null, text: string, tone: LogTone = 'neutral', cue?: LogCue) =>
    entries.push({ actorId, text, tone, ...(cue ? { cue } : {}) });

  switch (action.type) {
    case 'SHOW':
      // A tied Show that was turned down: everyone hears of it, but not the total or who tied.
      if (after.phase === 'AWAITING_ACTION') {
        add(action.playerId, "called Show: it's a tie, play continues", 'show');
      } else {
        entries.push(showEntry(after, action.playerId));
      }
      break;
    case 'TIMEOUT':
      add(action.playerId, 'ran out of time', 'danger');
      // A timeout on an empty hand is a Show.
      if (after.phase === 'ROUND_END' || after.phase === 'MATCH_END') {
        entries.push(showEntry(after, action.playerId));
      }
      break;
    case 'DROP': {
      const hand = getPlayer(before, action.playerId).hand;
      const dropped = hand.filter((c) => action.cardIds.includes(c.id));
      const matched = after.phase !== 'AWAITING_DRAW';
      add(
        action.playerId,
        `dropped ${labels(dropped)}${matched ? ': a match, no draw' : ''}`,
        matched ? 'match' : 'neutral',
        matched ? 'match' : 'drop',
      );
      break;
    }
    case 'DRAW':
      if (action.source === 'open') {
        const card = before.round.openPile
          .flatMap((g) => g.cards)
          .find((c) => c.id === action.cardId);
        add(
          action.playerId,
          `took ${card ? cardLabel(card) : 'a card'} from the open pile`,
          'neutral',
          'draw',
        );
      } else {
        const drawn = getPlayer(after, action.playerId).hand.at(-1);
        entries.push({
          actorId: action.playerId,
          tone: 'neutral',
          cue: 'draw',
          text: 'drew from the closed pile',
          ...(drawn ? { privateText: `drew ${cardLabel(drawn)}` } : {}),
        });
      }
      break;
    case 'REENTER':
      add(action.playerId, `re-entered at ${getPlayer(after, action.playerId).score}`, 'round');
      break;
    case 'NEXT_ROUND':
      if (after.phase !== 'MATCH_END') entries.push(roundDealtEntry(after));
      break;
  }

  // Emptying the closed pile triggers a reshuffle at the end of the turn.
  if (
    (action.type === 'DROP' || action.type === 'DRAW' || action.type === 'TIMEOUT') &&
    after.round.number === before.round.number &&
    after.round.closedPile.length > before.round.closedPile.length
  ) {
    add(null, 'The open pile was shuffled into a new closed pile');
  }

  if (after.lastRoundResult !== before.lastRoundResult && after.lastRoundResult) {
    for (const p of after.lastRoundResult.players) {
      if (p.eliminated) add(p.playerId, `got knocked out with ${p.scoreAfter}`, 'danger');
    }
  }
  if (after.phase === 'MATCH_END' && before.phase !== 'MATCH_END' && after.winnerId) {
    add(after.winnerId, 'won the match!', 'show', 'win');
  }
  return entries;
}

function showEntry(after: GameState, callerId: PlayerId): NewLogEntry {
  const result = after.lastRoundResult!;
  const caller = result.players.find((p) => p.playerId === callerId)!;
  return result.outcome === 'good'
    ? {
        actorId: callerId,
        tone: 'show',
        cue: 'show',
        text: `called Show with ${caller.handTotal}: Good Show`,
      }
    : {
        actorId: callerId,
        tone: 'danger',
        cue: 'badShow',
        text: `called Show with ${caller.handTotal}: Bad Show, +${caller.points}`,
      };
}
