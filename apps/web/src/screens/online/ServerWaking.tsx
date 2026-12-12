import { useSyncExternalStore } from 'react';
import { AlertIcon, Button, Panel, Spinner } from '../../ui';

/** Shown while the socket isn't connected yet: the free host can take ~30 s to wake. */
export const WAKING_TEXT = 'Waking up game server (~30s)…';
export const OFFLINE_TEXT = "You're offline. Playing with friends needs the internet.";

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

/** The device's network state, updated as it changes (online on the server render). */
const useIsOnline = () =>
  useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

/** The waiting message, with a way to play bots meanwhile instead of staring at a spinner. */
export function ServerWaking({ onPlayBots }: { onPlayBots?: (() => void) | undefined }) {
  const online = useIsOnline();
  return (
    <Panel glass className="flex flex-col gap-3">
      <p role="status" className="flex items-center gap-2 text-sm text-text-muted">
        {online ? <Spinner /> : <AlertIcon />}
        {online ? WAKING_TEXT : OFFLINE_TEXT}
      </p>
      {onPlayBots && (
        <Button variant="secondary" onClick={onPlayBots}>
          {online ? 'Play vs bots while waiting' : 'Play vs bots'}
        </Button>
      )}
    </Panel>
  );
}
