import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createMatch, DEFAULT_RULES, getPlayerView } from '@least-count/engine';
import type { RoomView } from '@least-count/protocol';
import type { Online } from '../../net/useOnline';
import { Lobby } from './Lobby';
import { OnlineEntry } from './OnlineEntry';
import { OnlineGame } from './OnlineGame';

const ok = async () => ({ ok: true as const });
const noop = () => {};

/** A stand-in for the connection hook: every request succeeds and does nothing. */
const online = {
  connection: 'online',
  room: null,
  receivedAt: 0,
  removed: null,
  resuming: false,
  create: ok,
  join: ok,
  leave: ok,
  update: ok,
  addBot: ok,
  setBotLevel: ok,
  kick: ok,
  transferHost: ok,
  start: ok,
  nextRound: ok,
  backToLobby: ok,
  act: ok,
  dismissRemoved: noop,
} as unknown as Online;

const seats: RoomView['seats'] = [
  { id: 'a', name: 'Asha', kind: 'human', botLevel: null, connected: true, botControlled: false },
  { id: 'b', name: 'Ravi', kind: 'human', botLevel: null, connected: false, botControlled: false },
  {
    id: 'c',
    name: 'Lakshmi',
    kind: 'bot',
    botLevel: 'hard',
    connected: true,
    botControlled: false,
  },
];

function lobby(you: string): RoomView {
  return {
    code: 'K7QXP',
    you,
    hostId: 'a',
    locked: false,
    status: 'lobby',
    config: DEFAULT_RULES,
    seats,
    game: null,
    log: [],
    turnElapsedMs: 0,
  };
}

const prefs = { fourColor: false };

describe('online screens', () => {
  it('renders the join form with an invite code and a removal notice', () => {
    const html = renderToStaticMarkup(
      <OnlineEntry
        initialName="Asha"
        initialCode="K7QXP"
        removed="kicked"
        connected
        onCreate={ok}
        onJoin={ok}
        onBack={noop}
      />,
    );
    expect(html).toContain('value="K7QXP"');
    expect(html).toContain('The host removed you');
  });

  it('gives the host controls and guests a read-only lobby', () => {
    const host = renderToStaticMarkup(
      <Lobby room={lobby('a')} online={online} prefs={prefs} onPrefsChange={noop} />,
    );
    expect(host).toContain('K7QXP');
    expect(host).toContain('Add a bot');
    expect(host).toContain('Remove Ravi');
    expect(host).toContain('Offline');
    expect(host).toContain('>Deal<');

    const guest = renderToStaticMarkup(
      <Lobby room={lobby('b')} online={online} prefs={prefs} onPrefsChange={noop} />,
    );
    expect(guest).not.toContain('Add a bot');
    expect(guest).not.toContain('Remove ');
    expect(guest).toContain('Waiting for Asha to deal');
  });

  it('renders the table from a room view', () => {
    const state = createMatch({
      players: seats.map(({ id, name }) => ({ id, name })),
      seed: 3,
    });
    const room: RoomView = {
      ...lobby('a'),
      status: 'playing',
      seats: seats.map((s) => (s.id === 'b' ? { ...s, botControlled: true } : s)),
      game: getPlayerView(state, 'a'),
      log: [{ id: 1, tone: 'round', actorId: null, text: 'Round 1 dealt. Open Joker: Q♠' }],
    };
    const html = renderToStaticMarkup(<OnlineGame room={room} online={online} prefs={prefs} />);
    expect(html).toContain('Round 1 dealt');
    expect(html).toContain('Bot playing');
    expect(html).toContain('Your hand');
  });
});
