import { useState, type ReactNode } from 'react';
import type { BotLevel, Card as CardData, PlayerId, PlayerView } from '@least-count/engine';
import type { ClientAction, LogEntry } from '@least-count/protocol';
import { secondsLeft as secondsLeftOf, useNow } from '../../game/useNow';
import { isOut, isWildIn, logText, opponentsInSeatOrder, toggleSelection } from '../../game/view';
import { AlertIcon, Button, Modal, Pill } from '../../ui';
import { Piles } from './Piles';
import { PlayerArea } from './PlayerArea';
import { RoundEndModal } from './RoundEndModal';
import { Scoreboard } from './Scoreboard';
import { Seat } from './Seat';

/**
 * The table, for solo and online play alike. It only shows a PlayerView and reports moves;
 * whoever renders it (SoloTable, OnlineGame) runs the game.
 */
export interface TableViewProps {
  view: PlayerView;
  log: readonly LogEntry[];
  fourColor: boolean;
  botLevels: Readonly<Record<PlayerId, BotLevel>>;
  /** Online only: seats whose player is offline, or played by a stand-in bot. */
  seatNotes?: Readonly<Record<PlayerId, 'offline' | 'standIn'>>;
  /** When the current turn (or round-end pause) began, on this device's clock. */
  turnStartedAt: number;
  countdownRunning: boolean;
  /** Your move. Resolves to false if it was refused (the error shows in `error`). */
  act: (move: ClientAction) => boolean | Promise<boolean>;
  error: string | null;
  clearError: () => void;
  /** Deal the next round now. Leave out when you can't (online, not the host). */
  nextRound?: (() => void) | undefined;
  /** Solo only: finish the match instantly once you're out. */
  skipToEnd?: (() => void) | undefined;
  /** A banner above the table, e.g. "Reconnecting…". */
  notice?: string | null | undefined;
  leaveWarning: string;
  onLeave: () => void;
  /** Shown instead of the table once the match is over and the player asks for results. */
  matchEnd: ReactNode;
}

/** Where on the oval (in % of the felt) opponent `i` of `n` sits: spread over the top arc. */
function seatPosition(i: number, n: number) {
  const angle = Math.PI + (Math.PI * (i + 1)) / (n + 1);
  return { left: `${50 + 50 * Math.cos(angle)}%`, top: `${50 + 50 * Math.sin(angle)}%` };
}

export function TableView(props: TableViewProps) {
  const { view, log, fourColor, act } = props;
  const [selected, setSelected] = useState<CardData[]>([]);
  const [showFinal, setShowFinal] = useState(false);
  const [scoresOpen, setScoresOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [leaveOpen, setLeaveOpen] = useState(false);

  const playing = view.phase === 'AWAITING_ACTION' || view.phase === 'AWAITING_DRAW';
  const yourTurn = playing && view.currentPlayerId === view.you;
  const canSelect = yourTurn && view.phase === 'AWAITING_ACTION';
  // Selection only means something on your turn, and only for cards still in hand.
  const liveSelected = canSelect
    ? selected.filter((c) => view.hand.some((h) => h.id === c.id))
    : [];
  const spectating = playing && isOut(view);

  const timerSeconds = view.config.turnTimerSeconds;
  const now = useNow(playing && timerSeconds > 0);
  const turnSecondsLeft =
    playing && timerSeconds > 0 ? secondsLeftOf(props.turnStartedAt, timerSeconds, now) : null;

  if (view.phase === 'MATCH_END' && showFinal) return <>{props.matchEnd}</>;

  const opponents = opponentsInSeatOrder(view);
  const seat = (p: (typeof opponents)[number]) => (
    <Seat
      player={p}
      level={props.botLevels[p.id]}
      isTurn={playing && view.currentPlayerId === p.id}
      isDealer={view.dealerId === p.id}
      secondsLeft={view.currentPlayerId === p.id ? turnSecondsLeft : null}
      eliminationScore={view.config.eliminationScore}
      fourColor={fourColor}
      isWild={(card) => isWildIn(view, card)}
      note={props.seatNotes?.[p.id]}
    />
  );
  const latest = log.at(-1);
  const latestText = latest ? logText(view, latest) : '';
  const scoreboard = <Scoreboard view={view} log={log} />;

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
            <span className="hidden sm:inline">{latestText}</span>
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
        <p className="truncate px-3 text-center text-xs text-text-muted sm:hidden">{latestText}</p>
        {props.notice && (
          <div className="flex justify-center px-3 pt-1" role="status">
            <Pill tone="danger" icon={<AlertIcon />}>
              {props.notice}
            </Pill>
          </div>
        )}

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
                  ? () => void act({ type: 'DRAW', source: 'closed' })
                  : undefined
              }
              onTakeOpen={
                yourTurn && view.phase === 'AWAITING_DRAW'
                  ? (card) => void act({ type: 'DRAW', source: 'open', cardId: card.id })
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
            props.clearError();
            setSelected(toggleSelection(liveSelected, card));
          }}
          onDrop={async () => {
            const ok = await act({ type: 'DROP', cardIds: liveSelected.map((c) => c.id) });
            if (ok) setSelected([]);
          }}
          onShow={() => void act({ type: 'SHOW' })}
          secondsLeft={yourTurn ? turnSecondsLeft : null}
          spectating={spectating}
          onSkipToEnd={props.skipToEnd}
          error={props.error}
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
            <Button variant="danger" onClick={props.onLeave}>
              Leave
            </Button>
          </>
        }
      >
        <p className="text-text-muted">{props.leaveWarning}</p>
      </Modal>

      {(view.phase === 'ROUND_END' || (view.phase === 'MATCH_END' && !showFinal)) && (
        <RoundEndModal
          view={view}
          fourColor={fourColor}
          endedAt={props.turnStartedAt}
          countdownRunning={props.countdownRunning}
          onNextRound={props.nextRound}
          onReenter={() => void act({ type: 'REENTER' })}
          onSeeResults={() => setShowFinal(true)}
        />
      )}
    </div>
  );
}
