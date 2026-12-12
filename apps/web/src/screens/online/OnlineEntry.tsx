import { useState } from 'react';
import {
  normalizeRoomCode,
  ROOM_CODE_LENGTH,
  type Ack,
  type RemovedReason,
} from '@least-count/protocol';
import { AlertIcon, AvatarPicker, Button, Panel, Pill, Spinner, StatusDot } from '../../ui';
import { ServerWaking } from './ServerWaking';

export interface OnlineEntryProps {
  initialName: string;
  /** From an invite link: fills in the Join form. */
  initialCode: string;
  removed: RemovedReason | null;
  connected: boolean;
  /** Your avatar (saved in preferences), sent when you create or join. */
  avatar: number;
  onAvatarChange: (avatar: number) => void;
  onCreate: (name: string) => Promise<Ack>;
  onJoin: (code: string, name: string) => Promise<Ack>;
  onBack: () => void;
  /** Leave for a solo game while the server wakes up. */
  onPlayBots?: (() => void) | undefined;
}

const REMOVED_TEXT: Record<RemovedReason, string> = {
  kicked: 'The host removed you from the room.',
  closed: 'That room has closed.',
  replaced: 'Your seat was opened in another tab.',
};

/** Pick a name, then create a room or join one with a code. */
export function OnlineEntry({
  initialName,
  initialCode,
  removed,
  connected,
  avatar,
  onAvatarChange,
  onCreate,
  onJoin,
  onBack,
  onPlayBots,
}: OnlineEntryProps) {
  const [name, setName] = useState(initialName);
  const [code, setCode] = useState(() => normalizeRoomCode(initialCode).slice(0, ROOM_CODE_LENGTH));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(request: () => Promise<Ack>) {
    setBusy(true);
    setError(null);
    const result = await request();
    setBusy(false);
    if (!result.ok) setError(result.error);
  }

  const codeReady = code.length === ROOM_CODE_LENGTH;

  return (
    <main className="lounge mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10">
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl sm:text-4xl">Play with friends</h1>
          <StatusDot
            tone={connected ? 'ok' : 'pending'}
            label={connected ? 'Server ready' : 'Waking server'}
          />
        </div>
        <Button variant="ghost" onClick={onBack}>
          Back
        </Button>
      </header>

      {removed && (
        <Pill tone="danger" icon={<AlertIcon />} className="self-start whitespace-normal">
          {REMOVED_TEXT[removed]}
        </Pill>
      )}
      {!connected && <ServerWaking onPlayBots={onPlayBots} />}

      <Panel glass className="flex flex-col gap-2">
        <AvatarPicker value={avatar} onChange={onAvatarChange} />
        <label htmlFor="online-name" className="text-sm text-text-muted">
          Your name
        </label>
        <input
          id="online-name"
          value={name}
          maxLength={20}
          autoComplete="nickname"
          placeholder="Player"
          onChange={(e) => setName(e.target.value)}
          className="min-h-12 rounded-xl border border-panel-border bg-bg px-4 text-text transition-colors duration-150 placeholder:text-text-muted hover:border-text-muted focus-visible:border-valid"
        />
      </Panel>

      <Panel glass className="flex flex-col gap-3">
        <h2 className="text-xl">Join a room</h2>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (codeReady) void run(() => onJoin(code, name));
          }}
        >
          <label htmlFor="room-code" className="sr-only">
            Room code
          </label>
          <div className="relative flex w-0 flex-1 flex-col">
            <input
              id="room-code"
              value={code}
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              placeholder="CODE"
              maxLength={ROOM_CODE_LENGTH + 4}
              onChange={(e) =>
                setCode(normalizeRoomCode(e.target.value).slice(0, ROOM_CODE_LENGTH))
              }
              className={`numeric min-h-12 w-full rounded-xl border bg-bg px-4 pb-1 text-center font-display text-2xl font-extrabold tracking-[0.4em] text-text uppercase transition-[border-color,box-shadow] duration-200 placeholder:text-text-muted placeholder:tracking-[0.2em] ${
                codeReady ? 'border-valid shadow-glow-valid' : 'border-panel-border'
              }`}
            />
            {/* One slot per character, filling as you type, so the length is obvious. */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-4 bottom-1.5 flex justify-center gap-1.5"
            >
              {Array.from({ length: ROOM_CODE_LENGTH }, (_, i) => (
                <span
                  key={i}
                  className={`h-0.5 w-5 rounded-full transition-[background-color,transform] duration-150 ease-out ${
                    i < code.length ? (codeReady ? 'bg-valid' : 'bg-primary') : 'bg-panel-border'
                  } ${i === code.length ? 'scale-x-125' : ''}`}
                />
              ))}
            </span>
          </div>
          <Button type="submit" variant="primary" disabled={!codeReady || busy || !connected}>
            {busy && codeReady ? (
              <Spinner className="border-on-primary border-t-transparent" />
            ) : null}
            Join
          </Button>
        </form>
      </Panel>

      <div className="flex items-center gap-3 text-sm text-text-muted">
        <span className="h-px flex-1 bg-panel-border" />
        or
        <span className="h-px flex-1 bg-panel-border" />
      </div>

      <Button
        variant="secondary"
        size="lg"
        disabled={busy || !connected}
        onClick={() => void run(() => onCreate(name))}
      >
        Create a room
      </Button>

      {error && (
        <Pill tone="danger" icon={<AlertIcon />} className="self-start whitespace-normal">
          <span role="alert">{error}</span>
        </Pill>
      )}
    </main>
  );
}
