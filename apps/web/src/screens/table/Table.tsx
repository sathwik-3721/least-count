import { toEngineAction } from '@least-count/protocol';
import { HUMAN_ID, type SoloSetup } from '../../game/solo';
import type { Prefs } from '../../game/storage';
import { useSoloGame } from '../../game/useSoloGame';
import { Button } from '../../ui';
import { MatchEnd } from '../MatchEnd';
import { TableView } from './TableView';

export interface TableProps {
  setup: SoloSetup;
  prefs: Prefs;
  onLeave: () => void;
  onChangeSetup: () => void;
}

/** Solo play: the table, driven by a match running in this browser. */
export function Table({ setup, prefs, onLeave, onChangeSetup }: TableProps) {
  const solo = useSoloGame(setup);
  const { game, view } = solo;

  return (
    <TableView
      // A new match (Play again) starts with fresh selection and modal state.
      key={solo.matchNumber}
      view={view}
      log={game.log}
      fourColor={prefs.fourColor}
      botLevels={game.bots}
      turnStartedAt={solo.turnStartedAt}
      countdownRunning={solo.countdownRunning}
      act={(move) => solo.act(toEngineAction(move, HUMAN_ID))}
      error={solo.error?.message ?? null}
      clearError={solo.clearError}
      nextRound={solo.nextRound}
      skipToEnd={solo.skipToEnd}
      leaveWarning="The match won't be saved."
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
