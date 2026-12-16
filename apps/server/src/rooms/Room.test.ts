import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chooseBotAction, seedRng, type PlayerId } from '@least-count/engine';
import {
  dealAnimationMs,
  NEXT_ROUND_SECONDS,
  REACTION_BURST,
  REACTION_MIN_GAP_MS,
  SEAT_HOLD_SECONDS,
  type ClientAction,
} from '@least-count/protocol';
import { systemClock } from './clock';
import { Room, RoomError } from './Room';

const HOST = { token: 'host-token-0000000', name: 'Asha' };
const T2 = 'guest-token-00000002';
const T3 = 'guest-token-00000003';

/** A deterministic stand-in for Math.random. */
function sequence(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeRoom() {
  const events = {
    changes: 0,
    removed: [] as { playerId: PlayerId; reason: string }[],
    reactions: [] as { playerId: PlayerId; emoji: string }[],
    closed: false,
  };
  const room = new Room('ABCDE', HOST, {
    clock: systemClock,
    random: sequence(),
    events: {
      onChange: () => events.changes++,
      onSeatRemoved: (_r, playerId, reason) => events.removed.push({ playerId, reason }),
      onClose: () => (events.closed = true),
      onReaction: (_r, playerId, emoji) => events.reactions.push({ playerId, emoji }),
    },
  });
  return { room, events, host: room.hostId };
}

/** Plays `playerId`'s turn the way a Medium bot would. */
function autoplay(room: Room, playerId: PlayerId) {
  const view = room.view(playerId).game!;
  const decision = chooseBotAction(view, 'medium', seedRng(view.turnNumber));
  if (!decision) return false;
  const a = decision.action;
  const move: ClientAction =
    a.type === 'DROP'
      ? { type: 'DROP', cardIds: a.cardIds }
      : a.type === 'DRAW'
        ? a.source === 'open'
          ? { type: 'DRAW', source: 'open', cardId: a.cardId }
          : { type: 'DRAW', source: 'closed' }
        : { type: a.type as 'SHOW' | 'REENTER' };
  room.act(playerId, move);
  return true;
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('seats', () => {
  it('makes the creator host and lets others join', () => {
    const { room, host } = makeRoom();
    const guest = room.join(T2, 'Asha');
    const view = room.view(guest);
    expect(view.hostId).toBe(host);
    expect(view.seats.map((s) => s.name)).toEqual(['Asha', 'Asha 2']);
    expect(room.join(T2, 'Someone else')).toBe(guest); // same tab, same seat
  });

  it('keeps the avatar each player joined with, and gives bots free ones', () => {
    const { room, host } = makeRoom();
    const guest = room.join(T2, 'B', 5);
    room.addBot(host, 'easy');
    room.addBot(host, 'easy');
    // The host joined without one (an older client): avatar 0. Bots skip 0 and 5.
    expect(room.view(guest).seats.map((s) => s.avatar)).toEqual([0, 5, 1, 2]);
  });

  it('names blank players by seat', () => {
    const { room } = makeRoom();
    const guest = room.join(T2, '   ');
    expect(room.view(guest).seats[1]!.name).toBe('Player 2');
  });

  it('refuses to join a locked, full or started room', () => {
    const { room, host } = makeRoom();
    room.update(host, { locked: true });
    expect(() => room.join(T2, 'B')).toThrow('locked');
    room.update(host, { locked: false });
    for (let i = 0; i < 7; i++) room.addBot(host, 'easy');
    expect(() => room.join(T2, 'B')).toThrow('full');
  });

  it('keeps host actions for the host', () => {
    const { room, host } = makeRoom();
    const guest = room.join(T2, 'B');
    expect(() => room.addBot(guest, 'easy')).toThrow(RoomError);
    expect(() => room.update(guest, { config: { showLimit: 7 } })).toThrow('Only the host');
    expect(() => room.start(guest)).toThrow('Only the host');
    expect(() => room.update(host, { config: { showLimit: 6 as 5 } })).toThrow('not allowed');
    room.update(host, { config: { showLimit: 7 } });
    expect(room.view(guest).config.showLimit).toBe(7);
  });

  it('adds named bots, changes their level and removes them', () => {
    const { room, host } = makeRoom();
    room.addBot(host, 'easy');
    room.addBot(host, 'hard');
    const [, ravi, lakshmi] = room.view(host).seats;
    expect([ravi!.name, lakshmi!.name]).toEqual(['Ravi', 'Lakshmi']);
    room.setBotLevel(host, ravi!.id, 'medium');
    expect(room.view(host).seats[1]!.botLevel).toBe('medium');
    room.kick(host, ravi!.id);
    expect(room.view(host).seats.map((s) => s.name)).toEqual(['Asha', 'Lakshmi']);
  });

  it('tells a kicked player and frees the seat in the lobby', () => {
    const { room, host, events } = makeRoom();
    const guest = room.join(T2, 'B');
    room.kick(host, guest);
    expect(events.removed).toEqual([{ playerId: guest, reason: 'kicked' }]);
    expect(room.hasSeat(guest)).toBe(false);
  });

  it('transfers host', () => {
    const { room, host } = makeRoom();
    const guest = room.join(T2, 'B');
    room.transferHost(host, guest);
    expect(room.hostId).toBe(guest);
    expect(() => room.addBot(host, 'easy')).toThrow('Only the host');
  });
});

describe('connections', () => {
  it('frees a lobby seat after the hold and passes the host on', () => {
    const { room, host } = makeRoom();
    const guest = room.join(T2, 'B');
    room.disconnect(host);
    expect(room.view(guest).seats[0]!.connected).toBe(false);
    vi.advanceTimersByTime(SEAT_HOLD_SECONDS * 1000 - 1);
    expect(room.hasSeat(host)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(room.hasSeat(host)).toBe(false);
    expect(room.hostId).toBe(guest);
  });

  it('gives the seat back if the player returns within the hold', () => {
    const { room, host } = makeRoom();
    room.disconnect(host);
    vi.advanceTimersByTime(30_000);
    expect(room.resume(HOST.token)).toBe(host);
    vi.advanceTimersByTime(60_000);
    expect(room.hasSeat(host)).toBe(true);
    expect(room.view(host).seats[0]!.connected).toBe(true);
  });

  it('refuses to resume an unknown token', () => {
    const { room } = makeRoom();
    expect(() => room.resume('nobody-0000000000')).toThrow('gone');
  });

  it('closes when the last player leaves', () => {
    const { room, host, events } = makeRoom();
    room.addBot(host, 'easy');
    room.leave(host);
    expect(events.closed).toBe(true);
  });

  it('closes when the last player stays away past the hold', () => {
    const { room, host, events } = makeRoom();
    room.disconnect(host);
    vi.advanceTimersByTime(SEAT_HOLD_SECONDS * 1000);
    expect(events.closed).toBe(true);
  });
});

describe('playing', () => {
  function startedWithBot() {
    const made = makeRoom();
    made.room.addBot(made.host, 'medium');
    made.room.update(made.host, { config: { turnTimerSeconds: 0 } });
    made.room.start(made.host);
    return made;
  }

  it('needs two players to start', () => {
    const { room, host } = makeRoom();
    expect(() => room.start(host)).toThrow('at least 2');
  });

  it("never shows a player anyone else's cards", () => {
    const { room, host } = makeRoom();
    const guest = room.join(T2, 'B');
    room.start(host);
    const guestHand = room.state!.players[1]!.hand;
    const hostView = JSON.stringify(room.view(host));
    for (const card of guestHand) expect(hostView).not.toContain(`"${card.id}"`);
    expect(room.view(guest).game!.hand).toEqual(guestHand);
    expect(hostView).not.toContain('rngState');
    expect(hostView).not.toContain('closedPile');
  });

  it('lets bots move on their own after a thinking delay', () => {
    const { room, host } = startedWithBot();
    expect(room.view(host).game!.currentPlayerId).toBe(host);
    autoplay(room, host);
    if (room.view(host).game!.phase === 'AWAITING_DRAW') autoplay(room, host);
    const bot = room.view(host).seats[1]!.id;
    expect(room.view(host).game!.currentPlayerId).toBe(bot);
    vi.advanceTimersByTime(5_000);
    const game = room.view(host).game!;
    expect(game.currentPlayerId === host || game.phase === 'ROUND_END').toBe(true);
  });

  it('lets a bot opening a round wait for the deal animation', () => {
    const { room, host } = makeRoom();
    room.addBot(host, 'medium');
    room.update(host, { config: { turnTimerSeconds: 0, showLimit: 'any' } });
    room.start(host);
    room.act(host, { type: 'SHOW' });
    room.nextRound(host);
    const bot = room.view(host).seats[1]!.id;
    expect(room.view(host).game!.currentPlayerId).toBe(bot); // the deal moved round
    // The deal animation, then the bot's usual second of thinking.
    vi.advanceTimersByTime(dealAnimationMs(2 * 7) + 999);
    expect(room.view(host).game!.currentPlayerId).toBe(bot);
    expect(room.view(host).game!.phase).toBe('AWAITING_ACTION');
    vi.advanceTimersByTime(1);
    const after = room.view(host).game!;
    expect(after.phase !== 'AWAITING_ACTION' || after.currentPlayerId !== bot).toBe(true);
  });

  it.each([
    ['resuming', () => {}],
    ['dropping and resuming', (room: Room, guest: PlayerId) => room.disconnect(guest)],
  ])("can't be stalled by a player %s over and over", (_name, before) => {
    const { room, host } = makeRoom();
    const guest = room.join(T2, 'B');
    room.addBot(host, 'medium');
    room.update(host, { config: { turnTimerSeconds: 0 } });
    room.start(host);
    const bot = room.view(host).seats[2]!.id;
    for (const id of [host, guest]) {
      const [card] = room.view(id).game!.hand;
      room.act(id, { type: 'DROP', cardIds: [card!.id] });
      if (room.view(id).game!.phase === 'AWAITING_DRAW') {
        room.act(id, { type: 'DRAW', source: 'closed' });
      }
    }
    expect(room.view(host).game!.currentPlayerId).toBe(bot);
    // A drop (1 s) and a draw (0.65 s), with a nudge every 500 ms.
    for (let i = 0; i < 4; i++) {
      before(room, guest);
      room.resume(T2);
      vi.advanceTimersByTime(500);
    }
    expect(room.view(host).game!.currentPlayerId).not.toBe(bot);
  });

  it('rejects moves out of turn with a readable error', () => {
    const { room, host } = makeRoom();
    const guest = room.join(T2, 'B');
    room.start(host);
    expect(() => room.act(guest, { type: 'SHOW' })).toThrow(RoomError);
  });

  it('runs the turn timer', () => {
    const { room, host } = makeRoom();
    room.join(T2, 'B');
    room.update(host, { config: { turnTimerSeconds: 15 } });
    room.start(host);
    // The clock starts once the deal animation has played.
    expect(room.view(host).turnElapsedMs).toBe(-dealAnimationMs(2 * 7));
    vi.advanceTimersByTime(dealAnimationMs(2 * 7) + 14_999);
    expect(room.view(host).game!.currentPlayerId).toBe(host);
    vi.advanceTimersByTime(1);
    expect(room.view(host).game!.currentPlayerId).not.toBe(host);
    expect(
      room.view(host).log.some((e) => e.actorId === host && e.text === 'ran out of time'),
    ).toBe(true);
  });

  it('lets a bot stand in for a player who stays away, until they return', () => {
    const { room, host } = makeRoom();
    const guest = room.join(T2, 'B');
    room.update(host, { config: { turnTimerSeconds: 0 } });
    room.start(host);
    room.disconnect(host);
    vi.advanceTimersByTime(SEAT_HOLD_SECONDS * 1000);
    expect(room.view(guest).seats[0]!.botControlled).toBe(true);
    expect(room.hostId).toBe(guest);
    vi.advanceTimersByTime(3_000);
    expect(room.view(guest).game!.currentPlayerId).not.toBe(host); // the stand-in played

    room.resume(HOST.token);
    expect(room.view(host).seats[0]!.botControlled).toBe(false);
  });

  it('only hands a disconnected player’s seat to a bot mid-game', () => {
    const { room, host, events } = makeRoom();
    const guest = room.join(T2, 'B');
    room.join(T3, 'C');
    room.start(host);
    expect(() => room.kick(host, guest)).toThrow('disconnected');
    room.disconnect(guest);
    room.kick(host, guest);
    const seat = room.view(host).seats[1]!;
    expect(seat.kind).toBe('bot');
    expect(events.removed).toEqual([{ playerId: guest, reason: 'kicked' }]);
    expect(() => room.resume(T2)).toThrow('gone');
  });

  /** Plays the host's turns until the match ends; returns whether a round end was seen. */
  function playToMatchEnd(room: Room, host: PlayerId) {
    let sawRoundEnd = false;
    for (let i = 0; i < 20_000; i++) {
      const game = room.view(host).game!;
      if (game.phase === 'MATCH_END') break;
      if (game.phase === 'ROUND_END') {
        sawRoundEnd = true;
        if (game.canReenter) autoplay(room, host);
        vi.advanceTimersByTime(NEXT_ROUND_SECONDS * 1000);
      } else if (game.currentPlayerId === host) {
        autoplay(room, host);
      } else {
        vi.advanceTimersByTime(1_000);
      }
    }
    expect(room.view(host).game!.phase).toBe('MATCH_END');
    return sawRoundEnd;
  }

  it('plays a whole match: rounds deal themselves, then everyone returns to the lobby', () => {
    const { room, host } = makeRoom();
    room.addBot(host, 'easy');
    room.addBot(host, 'hard');
    room.update(host, { config: { turnTimerSeconds: 0, eliminationScore: 100 } });
    room.start(host);

    expect(playToMatchEnd(room, host)).toBe(true);

    room.backToLobby(host);
    const view = room.view(host);
    expect(view.status).toBe('lobby');
    expect(view.game).toBeNull();
    expect(view.seats).toHaveLength(3);
  });

  it('frees the seat of a player whose hold ran out mid-match on return to the lobby', () => {
    const { room, host } = makeRoom();
    const guest = room.join(T2, 'B');
    room.addBot(host, 'easy');
    room.update(host, { config: { turnTimerSeconds: 0, eliminationScore: 100 } });
    room.start(host);
    room.disconnect(guest);
    vi.advanceTimersByTime(SEAT_HOLD_SECONDS * 1000);
    expect(room.view(host).seats[1]!.botControlled).toBe(true);

    playToMatchEnd(room, host);
    room.backToLobby(host);
    expect(room.hasSeat(guest)).toBe(false);
    expect(room.view(host).seats).toHaveLength(2);
    expect(room.hostId).toBe(host);
    expect(() => room.resume(T2)).toThrow('gone');
  });

  it('rematches with the same seats and rules: host only, only after the match, scores reset', () => {
    const { room, host } = makeRoom();
    const guest = room.join(T2, 'B');
    room.addBot(host, 'easy');
    room.update(host, { config: { turnTimerSeconds: 0, eliminationScore: 100 } });
    room.start(host);
    expect(() => room.rematch(host)).toThrow('still going');

    // The guest's hold runs out mid-match, so a stand-in plays their seat.
    room.disconnect(guest);
    vi.advanceTimersByTime(SEAT_HOLD_SECONDS * 1000);
    playToMatchEnd(room, host);
    const seatsBefore = room.view(host).seats.map((s) => s.id);
    expect(room.view(host).matchNumber).toBe(1);
    expect(() => room.rematch(guest)).toThrow('Only the host');

    room.rematch(host);
    const view = room.view(host);
    expect(view.status).toBe('playing');
    expect(view.matchNumber).toBe(2);
    expect(view.config.eliminationScore).toBe(100);
    expect(view.seats.map((s) => s.id)).toEqual(seatsBefore);
    expect(view.game!.roundNumber).toBe(1);
    expect(view.game!.players.every((p) => p.score === 0 && p.status !== 'eliminated')).toBe(true);
    expect(view.log).toHaveLength(1);
    // The stand-in keeps playing, and the player can still come back to their seat.
    expect(view.seats[1]!.botControlled).toBe(true);
    expect(room.resume(T2)).toBe(guest);
  });

  describe('Ready between rounds', () => {
    /** Two players and a bot, at the end of round 1. */
    function roundEnd() {
      const made = makeRoom();
      const { room, host } = made;
      const guest = room.join(T2, 'B');
      room.addBot(host, 'medium');
      room.update(host, { config: { showLimit: 'any', turnTimerSeconds: 0 } });
      room.start(host);
      expect(() => room.nextRound(guest)).toThrow('still going');
      room.act(host, { type: 'SHOW' });
      expect(room.view(host).game!.phase).toBe('ROUND_END');
      return { ...made, guest, round: () => room.view(host).game!.roundNumber };
    }

    it('deals once everyone is ready, and starts over the next time', () => {
      const { room, host, guest, round, events } = roundEnd();
      room.nextRound(host); // even the host waits for the others
      expect(round()).toBe(1);
      expect(room.view(guest).ready).toEqual([host]);
      const before = events.changes;
      room.nextRound(host); // a second tap changes nothing
      expect(events.changes).toBe(before);
      room.nextRound(guest);
      expect(round()).toBe(2);
      expect(room.view(guest).ready).toEqual([]);
    });

    it('still deals when the countdown ends', () => {
      const { room, guest, round } = roundEnd();
      vi.advanceTimersByTime(5_000);
      room.nextRound(guest); // doesn't restart the countdown
      vi.advanceTimersByTime(NEXT_ROUND_SECONDS * 1000 - 5_001);
      expect(round()).toBe(1);
      vi.advanceTimersByTime(1);
      expect(round()).toBe(2);
      expect(room.view(guest).ready).toEqual([]);
    });

    it.each([
      ['drops', (room: Room, id: PlayerId) => room.disconnect(id)],
      ['leaves', (room: Room, id: PlayerId) => room.leave(id)],
    ])("isn't held up by a player who %s", (_name, go) => {
      const { room, host, guest, round } = roundEnd();
      room.nextRound(host);
      go(room, guest);
      expect(round()).toBe(2);
    });

    it('waits for the countdown when nobody is connected', () => {
      const { room, host, guest, round } = roundEnd();
      room.disconnect(guest);
      room.disconnect(host);
      expect(round()).toBe(1);
      vi.advanceTimersByTime(NEXT_ROUND_SECONDS * 1000);
      expect(round()).toBe(2);
    });
  });

  it("doesn't change rules mid-game", () => {
    const { room, host } = startedWithBot();
    expect(() => room.update(host, { config: { showLimit: 7 } })).toThrow('between games');
    expect(() => room.addBot(host, 'easy')).toThrow('game is over');
  });
});

describe('reactions', () => {
  function playing() {
    const made = makeRoom();
    const guest = made.room.join(T2, 'Ravi');
    made.room.update(made.host, { config: { turnTimerSeconds: 0 } });
    made.room.start(made.host);
    return { ...made, guest };
  }

  it('passes a reaction on without changing the room or its log', () => {
    const { room, host, events } = playing();
    const before = { changes: events.changes, log: room.view(host).log };
    room.react(host, '🔥');
    expect(events.reactions).toEqual([{ playerId: host, emoji: '🔥' }]);
    expect(events.changes).toBe(before.changes);
    expect(room.view(host).log).toEqual(before.log);
  });

  it('only works at the table', () => {
    const { room, host, events } = makeRoom();
    expect(() => room.react(host, '👍')).toThrow('for the table');
    expect(events.reactions).toEqual([]);
  });

  it('allows one reaction a second', () => {
    const { room, host, events } = playing();
    room.react(host, '👍');
    vi.advanceTimersByTime(REACTION_MIN_GAP_MS - 1);
    expect(() => room.react(host, '👍')).toThrow('Slow down');
    vi.advanceTimersByTime(1);
    room.react(host, '👍');
    expect(events.reactions).toHaveLength(2);
  });

  it(`allows at most ${REACTION_BURST.count} in ${REACTION_BURST.windowMs / 1000} s`, () => {
    const { room, host, guest, events } = playing();
    for (let i = 0; i < REACTION_BURST.count; i++) {
      room.react(host, '😂');
      vi.advanceTimersByTime(REACTION_MIN_GAP_MS);
    }
    // Spaced a second apart, the next one still breaks the burst limit…
    expect(() => room.react(host, '😂')).toThrow('Slow down');
    // …but each player has their own budget.
    room.react(guest, '😮');
    // Once the first reaction leaves the window, there's room for one more.
    vi.advanceTimersByTime(REACTION_BURST.windowMs - REACTION_BURST.count * REACTION_MIN_GAP_MS);
    room.react(host, '😂');
    expect(() => room.react(host, '😂')).toThrow('Slow down');
    expect(events.reactions.filter((r) => r.playerId === host)).toHaveLength(
      REACTION_BURST.count + 1,
    );
  });
});
