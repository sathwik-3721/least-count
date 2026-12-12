import { BOT_LEVELS, type BotLevel, type RuleConfig } from '@least-count/engine';
import {
  AVATAR_COUNT,
  isReaction,
  normalizeRoomCode,
  type ClientAction,
  type Reaction,
  type RoomUpdate,
} from '@least-count/protocol';
import { RoomError } from './Room';

/**
 * Everything a client sends is untrusted. These turn raw payloads into typed values or throw a
 * RoomError. Rule values themselves are checked by the engine's resolveRuleConfig.
 */

type Raw = Record<string, unknown>;

function object(value: unknown): Raw {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new RoomError('Malformed request');
  }
  return value as Raw;
}

function string(value: unknown, max: number): string {
  if (typeof value !== 'string' || value.length > max) throw new RoomError('Malformed request');
  return value;
}

/** A tab's secret: long enough to be unguessable. */
export function parseToken(value: unknown): string {
  const token = string(value, 128);
  if (token.length < 16) throw new RoomError('Malformed request');
  return token;
}

export function parseName(value: unknown): string {
  return string(value ?? '', 200);
}

/** An avatar index; anything else (old clients included) gets the first avatar. */
export function parseAvatar(value: unknown): number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < AVATAR_COUNT
    ? (value as number)
    : 0;
}

export function parseCode(value: unknown): string {
  return normalizeRoomCode(string(value, 32));
}

export function parseLevel(value: unknown): BotLevel {
  if (!BOT_LEVELS.includes(value as BotLevel)) throw new RoomError('Unknown bot level');
  return value as BotLevel;
}

export function parsePlayerId(value: unknown): string {
  return string(value, 64);
}

/** One of the fixed REACTIONS; anything else (other emoji, text, markup) is refused. */
export function parseReaction(value: unknown): Reaction {
  if (!isReaction(value)) throw new RoomError('Unknown reaction');
  return value;
}

export function parseUpdate(value: unknown): RoomUpdate {
  const raw = object(value);
  const update: { config?: Partial<RuleConfig>; locked?: boolean } = {};
  if (raw.config !== undefined) update.config = object(raw.config) as Partial<RuleConfig>;
  if (raw.locked !== undefined) {
    if (typeof raw.locked !== 'boolean') throw new RoomError('Malformed request');
    update.locked = raw.locked;
  }
  return update;
}

export function parseAction(value: unknown): ClientAction {
  const raw = object(value);
  switch (raw.type) {
    case 'SHOW':
    case 'REENTER':
      return { type: raw.type };
    case 'DROP': {
      const ids = raw.cardIds;
      if (!Array.isArray(ids) || ids.length === 0 || ids.length > 8) {
        throw new RoomError('Malformed request');
      }
      return { type: 'DROP', cardIds: ids.map((id) => string(id, 16)) };
    }
    case 'DRAW':
      if (raw.source === 'closed') return { type: 'DRAW', source: 'closed' };
      if (raw.source === 'open') {
        return { type: 'DRAW', source: 'open', cardId: string(raw.cardId, 16) };
      }
      throw new RoomError('Malformed request');
    default:
      throw new RoomError('Unknown move');
  }
}
