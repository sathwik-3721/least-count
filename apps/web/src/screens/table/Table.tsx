import { toEngineAction } from '@least-count/protocol';
import { HUMAN_ID, type SoloGame, type SoloSetup } from '../../game/solo';
import type { Prefs } from '../../game/storage';
import { useSoloGame } from '../../game/useSoloGame';
import { Button } from '../../ui';
import { MatchEnd } from '../MatchEnd';
import { TableView } from './TableView';

export interface TableProps {
  setup: SoloSetup;
  /** A match saved before a refresh, to carry on instead of dealing a new one. */
  restored?: SoloGame | null;
  prefs: Prefs;
  onPrefsChange: (prefs: Prefs) => void;
  onLeave: () => void;
  onChangeSetup: () => void;
}

/** Solo play: the table, driven by a match running in this browser. */
export function Table({ setup, restored, prefs, onPrefsChange, onLeave, onChangeSetup }: TableProps) {
  const solo = useSoloGame(setup, restored);
  const { game, view } = solo;

  return (
    <TableView
      // A new match (Play again) starts with fresh selection and modal state.
      key={solo.matchNumber}
      view={view}
      log={game.log}
      fourColor={prefs.fourColor}
      soundEnabled={prefs.soundEnabled}
      onSoundEnabledChange={(soundEnabled) => onPrefsChange({ ...prefs, soundEnabled })}
      tableTheme={prefs.tableTheme}
      orientation={prefs.orientation}
      botLevels={game.bots}
      turnStartedAt={solo.turnStartedAt}
      countdownRunning={solo.countdownRunning}
      act={(move) => solo.act(toEngineAction(move, HUMAN_ID))}
      error={solo.error?.message ?? null}
      clearError={solo.clearError}
      nextRound={solo.nextRound}
      skipToEnd={solo.skipToEnd}
      leaveWarning="This match will end. A refresh keeps it, but leaving doesn't."
      onLeave={onLeave}
      matchEnd={
        <MatchEnd
          view={view}
          bots={game.bots}
          actions={
            <>
              <Button variant="primary" size="lg" onClick={solo.restart}>
                Play again
              </Button>
              <Button onClick={onChangeSetup}>Change setup</Button>
              <Button variant="ghost" onClick={onLeave}>
                Home
              </Button>
            </>
          }
        />
      }
    />
  );
}
