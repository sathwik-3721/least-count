import { cleanName } from '@least-count/protocol';
import type { Prefs } from '../../game/storage';
import { useOnline } from '../../net/useOnline';
import { Lobby } from './Lobby';
import { OnlineEntry } from './OnlineEntry';
import { OnlineGame } from './OnlineGame';
import { ServerWaking } from './ServerWaking';

export interface OnlineProps {
  prefs: Prefs;
  onPrefsChange: (prefs: Prefs) => void;
  /** From an invite link. */
  inviteCode: string;
  savedName: string;
  onNameUsed: (name: string) => void;
  onExit: () => void;
  /** Go play a solo game while the server is still waking up. */
  onPlayBots: () => void;
}

/** Everything online: the join/create form, the lobby, and the table. One connection for all. */
export function Online({
  prefs,
  onPrefsChange,
  inviteCode,
  savedName,
  onNameUsed,
  onExit,
  onPlayBots,
}: OnlineProps) {
  const online = useOnline();
  const { room } = online;

  if (!room) {
    if (online.resuming) {
      return (
        <main className="lounge flex min-h-dvh flex-col items-center justify-center gap-6 p-6">
          <p role="status" className="text-lg">
            Rejoining your table…
          </p>
          {online.connection !== 'online' && (
            <div className="w-full max-w-sm">
              <ServerWaking />
            </div>
          )}
        </main>
      );
    }
    return (
      <OnlineEntry
        initialName={savedName}
        initialCode={inviteCode}
        removed={online.removed}
        connected={online.connection === 'online'}
        avatar={prefs.avatar}
        onAvatarChange={(avatar) => onPrefsChange({ ...prefs, avatar })}
        onCreate={(name) => {
          onNameUsed(cleanName(name));
          return online.create(name, prefs.avatar);
        }}
        onJoin={(code, name) => {
          onNameUsed(cleanName(name));
          return online.join(code, name, prefs.avatar);
        }}
        onBack={onExit}
        onPlayBots={onPlayBots}
      />
    );
  }

  if (room.status === 'lobby' || !room.game) {
    return <Lobby room={room} online={online} prefs={prefs} onPrefsChange={onPrefsChange} />;
  }
  return <OnlineGame room={room} online={online} prefs={prefs} onPrefsChange={onPrefsChange} />;
}
