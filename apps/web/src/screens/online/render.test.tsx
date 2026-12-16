import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { applyAction, createMatch, DEFAULT_RULES, getPlayerView } from '@least-count/engine';
import type { RoomView } from '@least-count/protocol';
import { DEFAULT_PREFS } from '../../game/storage';
import { inviteCodeFromLocation } from '../../net/session';
import type { Online } from '../../net/useOnline';
import { Lobby } from './Lobby';
import { OnlineEntry } from './OnlineEntry';
import { OnlineGame } from './OnlineGame';
import { WAKING_TEXT } from './ServerWaking';

const ok = async () => ({ ok: true as const });
const noop = () => {};

/** A stand-in for the connection hook: every request succeeds and does nothing. */
const online = {
  connection: 'online',
  room: null,
  receivedAt: 0,
  removed: null,
  resuming: false,
  reactions: {},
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
  react: ok,
  dismissRemoved: noop,
} as unknown as Online;

const seats: RoomView['seats'] = [
  {
    id: 'a',
    name: 'Asha',
    avatar: 1,
    kind: 'human',
    botLevel: null,
    connected: true,
    botControlled: false,
  },
  {
    id: 'b',
    name: 'Ravi',
    avatar: 1,
    kind: 'human',
    botLevel: null,
    connected: false,
    botControlled: false,
  },
  {
    id: 'c',
    name: 'Lakshmi',
    avatar: 2,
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
    matchNumber: 0,
    log: [],
    ready: [],
    turnElapsedMs: 0,
  };
}

const prefs = DEFAULT_PREFS;

describe('online screens', () => {
  it('renders the join form with an invite code and a removal notice', () => {
    const html = renderToStaticMarkup(
      <OnlineEntry
        avatar={0}
        onAvatarChange={() => {}}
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
    expect(html).toContain('Server ready');
    expect(html).not.toContain(WAKING_TEXT);
  });

  it('pre-fills the Join input from a ?room= invite link', () => {
    const code = inviteCodeFromLocation({ search: '?room=k7qxp', hash: '' });
    const html = renderToStaticMarkup(
      <OnlineEntry
        avatar={0}
        onAvatarChange={() => {}}
        initialName=""
        initialCode={code ?? ''}
        removed={null}
        connected
        onCreate={ok}
        onJoin={ok}
        onBack={noop}
      />,
    );
    expect(html).toMatch(/id="room-code"[^>]*value="K7QXP"/);
  });

  it('while the server wakes up, says so and offers bots meanwhile', () => {
    const html = renderToStaticMarkup(
      <OnlineEntry
        avatar={0}
        onAvatarChange={() => {}}
        initialName=""
        initialCode=""
        removed={null}
        connected={false}
        onCreate={ok}
        onJoin={ok}
        onBack={noop}
        onPlayBots={noop}
      />,
    );
    expect(html).toContain(WAKING_TEXT);
    expect(html).toContain('Waking up game server (~30s)');
    expect(html).toContain('Play vs bots while waiting');
    expect(html).not.toContain('Connecting to the server');
  });

  it('gives the lobby a one-click Copy invite link button', () => {
    const html = renderToStaticMarkup(
      <Lobby room={lobby('b')} online={online} prefs={prefs} onPrefsChange={noop} />,
    );
    expect(html).toContain('Copy invite link');
    expect(html).toContain('Other players&#x27; emoji reactions');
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
    for (const html of [host, guest]) expect(html).toMatch(/<button[^>]*>How to play<\/button>/);
  });

  function playingRoom(): RoomView {
    const state = createMatch({
      players: seats.map(({ id, name }) => ({ id, name })),
      seed: 3,
    });
    return {
      ...lobby('a'),
      status: 'playing',
      seats: seats.map((s) => (s.id === 'b' ? { ...s, botControlled: true } : s)),
      game: getPlayerView(state, 'a'),
      log: [{ id: 1, tone: 'round', actorId: null, text: 'Round 1 dealt. Open Joker: Q♠' }],
    };
  }

  it('renders the table from a room view', () => {
    const html = renderToStaticMarkup(
      <OnlineGame
        room={playingRoom()}
        online={online}
        prefs={{ ...prefs, tableTheme: 'vip' }}
        onPrefsChange={noop}
      />,
    );
    expect(html).toContain('felt-vip');
    expect(html).toContain('Round 1 dealt');
    expect(html).toContain('Bot playing');
    expect(html).toContain('Your hand');
  });

  it('at round end, everyone can tap Ready and sees who the table waits for', () => {
    const start = createMatch({
      players: seats.map(({ id, name }) => ({ id, name })),
      config: { showLimit: 'any' },
      seed: 3,
    });
    const shown = applyAction(start, { type: 'SHOW', playerId: 'a' });
    if (!shown.ok) throw new Error(shown.error.message);
    const render = (you: string, ready: string[]) =>
      renderToStaticMarkup(
        <OnlineGame
          room={{
            ...playingRoom(),
            you,
            seats: seats.map((s) => ({ ...s, connected: true })),
            game: getPlayerView(shown.state, you),
            ready,
          }}
          online={online}
          prefs={prefs}
          onPrefsChange={noop}
        />,
      );
    // Ravi isn't the host, and has the button too. Asha's tick shows on their row.
    const ravi = render('b', ['a']);
    expect(ravi).toMatch(/<button[^>]*>Ready/);
    expect(ravi).toContain('</svg> Ready');
    const asha = render('a', ['a']);
    expect(asha).not.toMatch(/<button[^>]*>Ready/);
    expect(asha).toContain('Waiting for Ravi…');
  });

  it("shows reactions over seats, and hides other players' when muted", () => {
    const reacting = {
      ...online,
      reactions: { a: { id: 1, emoji: '🔥' }, b: { id: 2, emoji: '😂' } },
    } as Online;
    const render = (muteReactions: boolean) =>
      renderToStaticMarkup(
        <OnlineGame
          room={playingRoom()}
          online={reacting}
          prefs={{ ...prefs, muteReactions }}
          onPrefsChange={noop}
        />,
      );

    const shown = render(false);
    expect(shown).toContain('aria-label="React"');
    expect(shown).toContain('🔥');
    expect(shown).toContain('😂');
    expect(shown).toContain('You: fire. Ravi: laughing');

    const muted = render(true);
    expect(muted).toContain('🔥'); // your own still shows
    expect(muted).not.toContain('😂');
  });
});
