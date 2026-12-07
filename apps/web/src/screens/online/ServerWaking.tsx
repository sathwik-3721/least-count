import { Button, Panel, Spinner } from '../../ui';

/** Shown while the socket isn't connected yet: the free host can take ~30 s to wake. */
export const WAKING_TEXT = 'Waking up game server (~30s)…';

/** The waiting message, with a way to play bots meanwhile instead of staring at a spinner. */
export function ServerWaking({ onPlayBots }: { onPlayBots?: (() => void) | undefined }) {
  return (
    <Panel glass className="flex flex-col gap-3">
      <p role="status" className="flex items-center gap-2 text-sm text-text-muted">
        <Spinner />
        {WAKING_TEXT}
      </p>
      {onPlayBots && (
        <Button variant="secondary" onClick={onPlayBots}>
          Play vs bots while waiting
        </Button>
      )}
    </Panel>
  );
}
