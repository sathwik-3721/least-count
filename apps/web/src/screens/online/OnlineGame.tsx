import { useState } from 'react';
import type { BotLevel, PlayerId } from '@least-count/engine';
import type { ClientAction, RoomView } from '@least-count/protocol';
import type { Prefs } from '../../game/storage';
import type { Online } from '../../net/useOnline';
import { Button } from '../../ui';
import { MatchEnd } from '../MatchEnd';
import { TableView } from '../table/TableView';

export interface OnlineGameProps {
  room: RoomView;
  online: Online;
  prefs: Prefs;
  onPrefsChange: (prefs: Prefs) => void;
}

/** Online play: the table, driven by the server's view of the match. */
export function OnlineGame({ room, online, prefs, onPrefsChange }: OnlineGameProps) {
  const [error, setError] = useState<string | null>(null);
  const game = room.game!;
  const isHost = room.you === room.hostId;
  const host = room.seats.find((s) => s.id === room.hostId);

  const botLevels: Record<PlayerId, BotLevel> = {};
  const seatNotes: Record<PlayerId, 'offline' | 'standIn'> = {};
  const avatars: Record<PlayerId, number> = {};
  for (const seat of room.seats) {
    avatars[seat.id] = seat.avatar;
    if (seat.kind === 'bot' && seat.botLevel) botLevels[seat.id] = seat.botLevel;
    if (seat.botControlled) seatNotes[seat.id] = 'standIn';
    else if (!seat.connected) seatNotes[seat.id] = 'offline';
  }

  // Muted: only your own reactions still show.
  const shownReactions = prefs.muteReactions
    ? Object.fromEntries(Object.entries(online.reactions).filter(([id]) => id === room.you))
    : online.reactions;

  async function act(move: ClientAction) {
    const result = await online.act(move);
    setError(result.ok ? null : result.error);
    return result.ok;
  }

  return (
    <TableView
      // A rematch starts round 1 again: a fresh table, so the deal and Show reveal play.
      key={room.matchNumber}
      view={game}
      log={room.log}
      fourColor={prefs.fourColor}
      matchMarks={prefs.matchMarks}
      tableTheme={prefs.tableTheme}
      orientation={prefs.orientation}
      tips={{
        seen: prefs.tipsSeen,
        onSeen: (id) => onPrefsChange({ ...prefs, tipsSeen: [...prefs.tipsSeen, id] }),
      }}
      sound={{ on: prefs.sound, onChange: (sound) => onPrefsChange({ ...prefs, sound }) }}
      botLevels={botLevels}
      avatars={avatars}
      seatNotes={seatNotes}
      // The server says how long ago the turn began; count from there on this device's clock.
      turnStartedAt={online.receivedAt - room.turnElapsedMs}
      countdownRunning={game.phase === 'ROUND_END'}
      act={act}
      error={error}
      clearError={() => setError(null)}
      nextRound={() => void online.nextRound()}
      ready={{
        ids: room.ready,
        waitingFor: room.seats
          .filter((s) => s.kind === 'human' && s.connected && !room.ready.includes(s.id))
          .map((s) => s.name),
      }}
      notice={online.connection === 'online' ? null : 'Reconnecting…'}
      leaveWarning="A bot will take your seat for the rest of this match."
      onLeave={() => void online.leave()}
      reactions={{
        shown: shownReactions,
        onReact: (emoji) => void online.react(emoji),
        muted: prefs.muteReactions,
        onMutedChange: (muteReactions) => onPrefsChange({ ...prefs, muteReactions }),
      }}
      matchEnd={
        <MatchEnd
          view={game}
          bots={botLevels}
          avatars={avatars}
          actions={
            <>
              {isHost ? (
                <>
                  <Button variant="primary" size="lg" onClick={() => void online.rematch()}>
                    Play again
                  </Button>
                  <Button variant="secondary" onClick={() => void online.backToLobby()}>
                    Back to the lobby
                  </Button>
                </>
              ) : (
                <p className="flex min-h-12 items-center text-text-muted">
                  Waiting for {host?.name ?? 'the host'} to play again…
                </p>
              )}
              <Button variant="ghost" onClick={() => void online.leave()}>
                Leave room
              </Button>
            </>
          }
        />
      }
    />
  );
}
