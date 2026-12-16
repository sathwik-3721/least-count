import { toEngineAction } from '@least-count/protocol';
import { HUMAN_ID, type SoloGame, type SoloSetup } from '../../game/solo';
import type { Prefs } from '../../game/storage';
import { useSoloGame } from '../../game/useSoloGame';
import { soloAvatars } from '../../game/view';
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
export function Table({
  setup,
  restored,
  prefs,
  onPrefsChange,
  onLeave,
  onChangeSetup,
}: TableProps) {
  const solo = useSoloGame(setup, restored);
  const { game, view } = solo;
  const avatars = soloAvatars(view.players, HUMAN_ID, prefs.avatar);

  return (
    <TableView
      // A new match (Play again) starts with fresh selection and modal state.
      key={solo.matchNumber}
      view={view}
      log={game.log}
      fourColor={prefs.fourColor}
      matchMarks={prefs.matchMarks}
      tableTheme={prefs.tableTheme}
      orientation={prefs.orientation}
      tips={{
        seen: prefs.tipsSeen,
        onSeen: (id) => onPrefsChange({ ...prefs, tipsSeen: [...prefs.tipsSeen, id] }),
      }}
      sound={{ on: prefs.sound, onChange: (sound) => onPrefsChange({ ...prefs, sound }) }}
      botLevels={game.bots}
      avatars={avatars}
      turnStartedAt={solo.turnStartedAt}
      countdownRunning={solo.countdownRunning}
      act={(move) => solo.act(toEngineAction(move, HUMAN_ID))}
      error={solo.error?.message ?? null}
      clearError={solo.clearError}
      nextRound={solo.nextRound}
      // The Hint button is off for now; uncomment to bring it back (issue #32).
      // hint={solo.hint}
      skipToEnd={solo.skipToEnd}
      leaveWarning="This match will end. A refresh keeps it, but leaving doesn't."
      onLeave={onLeave}
      matchEnd={
        <MatchEnd
          view={view}
          bots={game.bots}
          avatars={avatars}
          actions={
            <>
              {game.hintsUsed > 0 && (
                <p className="w-full text-center text-sm text-text-muted">
                  You used {game.hintsUsed} {game.hintsUsed === 1 ? 'hint' : 'hints'} this match.
                </p>
              )}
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
