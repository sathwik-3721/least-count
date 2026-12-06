import { useState } from 'react';
import type { Card as CardData } from '@least-count/engine';
import { HUMAN_ID, isHumanOut, type SoloSetup } from '../../game/solo';
import type { Prefs } from '../../game/storage';
import { useSoloGame } from '../../game/useSoloGame';
import { secondsLeft as secondsLeftOf, useNow } from '../../game/useNow';
import { isWildIn, opponentsInSeatOrder, toggleSelection } from '../../game/view';
import { Button, Modal } from '../../ui';
import { MatchEnd } from '../MatchEnd';
import { Piles } from './Piles';
import { PlayerArea } from './PlayerArea';
import { RoundEndModal } from './RoundEndModal';
import { Scoreboard } from './Scoreboard';
import { Seat } from './Seat';

export interface TableProps {
  setup: SoloSetup;
  prefs: Prefs;
  onLeave: () => void;
  onChangeSetup: () => void;
}

/** Where on the oval (in % of the felt) opponent `i` of `n` sits: spread over the top arc. */
function seatPosition(i: number, n: number) {
  const angle = Math.PI + (Math.PI * (i + 1)) / (n + 1);
  return { left: `${50 + 50 * Math.cos(angle)}%`, top: `${50 + 50 * Math.sin(angle)}%` };
}

export function Table({ setup, prefs, onLeave, onChangeSetup }: TableProps) {
  const solo = useSoloGame(setup);
  const { game, view } = solo;
  const [selected, setSelected] = useState<CardData[]>([]);
  const [showFinal, setShowFinal] = useState(false);
  const [scoresOpen, setScoresOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [leaveOpen, setLeaveOpen] = useState(false);

  const { fourColor } = prefs;
  const playing = view.phase === 'AWAITING_ACTION' || view.phase === 'AWAITING_DRAW';
  const yourTurn = playing && view.currentPlayerId === HUMAN_ID;
  const canSelect = yourTurn && view.phase === 'AWAITING_ACTION';
  // Selection only means something on your turn, and only for cards still in hand.
  const liveSelected = canSelect
    ? selected.filter((c) => view.hand.some((h) => h.id === c.id))
    : [];
  const spectating = playing && isHumanOut(game);

  const timerSeconds = view.config.turnTimerSeconds;
  const now = useNow(playing && timerSeconds > 0);
  const turnSecondsLeft =
    playing && timerSeconds > 0 ? secondsLeftOf(solo.turnStartedAt, timerSeconds, now) : null;

  if (view.phase === 'MATCH_END' && showFinal) {
    return (
      <MatchEnd
        view={view}
        bots={game.bots}
        onPlayAgain={() => {
          setShowFinal(false);
          setSelected([]);
          solo.restart();
        }}
        onChangeSetup={onChangeSetup}
        onHome={onLeave}
      />
    );
  }

  const opponents = opponentsInSeatOrder(view);
  const seat = (p: (typeof opponents)[number]) => (
    <Seat
      player={p}
      level={game.bots[p.id]}
      isTurn={playing && view.currentPlayerId === p.id}
      isDealer={view.dealerId === p.id}
      secondsLeft={view.currentPlayerId === p.id ? turnSecondsLeft : null}
      eliminationScore={view.config.eliminationScore}
      fourColor={fourColor}
      isWild={(card) => isWildIn(view, card)}
    />
  );
  const latest = game.log.at(-1);
  const scoreboard = <Scoreboard view={view} log={game.log} />;

  return (
    <div className="flex h-dvh overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-2 px-3 pt-2">
          <Button variant="ghost" onClick={() => setLeaveOpen(true)}>
            Leave
          </Button>
          <p
            aria-live="polite"
            className="min-w-0 flex-1 truncate text-center text-sm text-text-muted"
          >
            <span className="numeric mr-2 font-semibold text-text">Round {view.roundNumber}</span>
            <span className="hidden sm:inline">{latest?.text}</span>
          </p>
          <Button variant="ghost" className="md:hidden" onClick={() => setScoresOpen(true)}>
            Scores
          </Button>
          <Button
            variant="ghost"
            className="hidden md:inline-flex"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen((o) => !o)}
          >
            {drawerOpen ? 'Hide scores' : 'Scores'}
          </Button>
        </header>
        <p className="truncate px-3 text-center text-xs text-text-muted sm:hidden">
          {latest?.text}
        </p>

        <div className="relative flex min-h-0 flex-1 flex-col md:block">
          <div className="flex flex-wrap justify-center gap-2 px-2 pt-3 md:hidden">
            {opponents.map((p) => (
              <div key={p.id}>{seat(p)}</div>
            ))}
          </div>

          <div className="felt relative m-2 flex min-h-48 flex-1 items-center justify-center rounded-[2rem] md:absolute md:inset-x-12 md:top-24 md:bottom-8 md:m-0 md:rounded-[50%]">
            <Piles
              view={view}
              fourColor={fourColor}
              onDrawClosed={
                yourTurn && view.phase === 'AWAITING_DRAW' && view.closedCount > 0
                  ? () => solo.act({ type: 'DRAW', playerId: HUMAN_ID, source: 'closed' })
                  : undefined
              }
              onTakeOpen={
                yourTurn && view.phase === 'AWAITING_DRAW'
                  ? (card) =>
                      solo.act({
                        type: 'DRAW',
                        playerId: HUMAN_ID,
                        source: 'open',
                        cardId: card.id,
                      })
                  : undefined
              }
            />
            {opponents.map((p, i) => (
              <div
                key={p.id}
                className="absolute hidden -translate-x-1/2 -translate-y-1/2 md:block"
                style={seatPosition(i, opponents.length)}
              >
                {seat(p)}
              </div>
            ))}
          </div>
        </div>

        <PlayerArea
          view={view}
          fourColor={fourColor}
          selected={liveSelected}
          onToggle={(card) => {
            solo.clearError();
            setSelected(toggleSelection(liveSelected, card));
          }}
          onDrop={() => {
            if (
              solo.act({ type: 'DROP', playerId: HUMAN_ID, cardIds: liveSelected.map((c) => c.id) })
            ) {
              setSelected([]);
            }
          }}
          onShow={() => solo.act({ type: 'SHOW', playerId: HUMAN_ID })}
          secondsLeft={yourTurn ? turnSecondsLeft : null}
          spectating={spectating}
          onSkipToEnd={solo.skipToEnd}
          error={solo.error?.message ?? null}
        />
      </div>

      {drawerOpen && (
        <aside className="hidden w-72 shrink-0 overflow-y-auto border-l border-panel-border bg-panel p-4 md:block">
          {scoreboard}
        </aside>
      )}

      <Modal open={scoresOpen} onClose={() => setScoresOpen(false)} title="Scores">
        {scoreboard}
      </Modal>

      <Modal
        open={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        title="Leave this match?"
        actions={
          <>
            <Button variant="ghost" onClick={() => setLeaveOpen(false)}>
              Keep playing
            </Button>
            <Button variant="danger" onClick={onLeave}>
              Leave
            </Button>
          </>
        }
      >
        <p className="text-text-muted">The match won't be saved.</p>
      </Modal>

      {(view.phase === 'ROUND_END' || (view.phase === 'MATCH_END' && !showFinal)) && (
        <RoundEndModal
          view={view}
          fourColor={fourColor}
          endedAt={solo.turnStartedAt}
          countdownRunning={solo.countdownRunning}
          onNextRound={solo.nextRound}
          onReenter={() => solo.act({ type: 'REENTER', playerId: HUMAN_ID })}
          onSeeResults={() => setShowFinal(true)}
        />
      )}
    </div>
  );
}
