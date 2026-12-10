import { useCallback, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { BotLevel, Card as CardData, PlayerId, PlayerView } from '@least-count/engine';
import type { ClientAction, LogEntry, Reaction } from '@least-count/protocol';
import { REACTION_NAMES } from '../../game/reactions';
import type { TableTheme } from '../../game/storage';
import { secondsLeft as secondsLeftOf, useNow } from '../../game/useNow';
import {
  dropLabel,
  isOut,
  isWildIn,
  logText,
  opponentsInSeatOrder,
  toggleSelection,
} from '../../game/view';
import { AlertIcon, Button, EASE_OUT, fractionLeft, Modal, Pill } from '../../ui';
import { Piles } from './Piles';
import { PlayerArea } from './PlayerArea';
import { ReactionBubble, ReactionTray } from './Reactions';
import { RoundEndModal } from './RoundEndModal';
import { Scoreboard } from './Scoreboard';
import { Seat } from './Seat';
import { ShowReveal } from './ShowReveal';
import { useHandDrag } from './useHandDrag';
import type { ShownReaction } from '../../net/useOnline';

/** Online only: quick emoji reactions over the seats, and the tray to send one. */
export interface TableReactions {
  /** What's showing over each seat right now (yours included). Muted players are left out. */
  shown: Readonly<Record<PlayerId, ShownReaction>>;
  onReact: (emoji: Reaction) => void;
  muted: boolean;
  onMutedChange: (muted: boolean) => void;
}

/**
 * The table, for solo and online play alike. It only shows a PlayerView and reports moves;
 * whoever renders it (SoloTable, OnlineGame) runs the game.
 */
export interface TableViewProps {
  view: PlayerView;
  log: readonly LogEntry[];
  fourColor: boolean;
  /** The cloth: Classic Felt (default) or VIP Lounge. Cards and controls look the same on both. */
  tableTheme?: TableTheme | undefined;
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
  /** Online only. Leave out and there's no React button. */
  reactions?: TableReactions | undefined;
}

/**
 * Where on the oval (in % of the felt) opponent `i` of `n` sits: spread over the top arc.
 * Seats at the sides are centred on the rim. The higher up the arc a seat is, the more it rises
 * until its bottom edge sits just inside the rim, so it never lands on the piles in the middle.
 */
function seatPosition(i: number, n: number): CSSProperties {
  const angle = Math.PI + (Math.PI * (i + 1)) / (n + 1);
  const rise = -Math.sin(angle); // 0 at the sides, 1 at the very top
  return {
    left: `${50 + 50 * Math.cos(angle)}%`,
    top: `${50 + 50 * Math.sin(angle)}%`,
    transform: `translate(-50%, calc(${-50 - 50 * rise}% + ${1.5 * rise}rem))`,
  };
}

export function TableView(props: TableViewProps) {
  const { view, log, fourColor, act } = props;
  const [selected, setSelected] = useState<CardData[]>([]);
  const [showFinal, setShowFinal] = useState(false);
  const [scoresOpen, setScoresOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [leaveOpen, setLeaveOpen] = useState(false);
  // The last round whose Show reveal has played. Starts at the current result, so joining or
  // refreshing during a round-end goes straight to the modal.
  const resultRound = view.lastRoundResult?.roundNumber ?? 0;
  const [revealedRound, setRevealedRound] = useState(resultRound);
  const finishReveal = useCallback(() => setRevealedRound(resultRound), [resultRound]);
  const dropZone = useRef<HTMLDivElement>(null);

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
  const turnFraction =
    playing && timerSeconds > 0 ? fractionLeft(props.turnStartedAt, timerSeconds, now) : null;

  const handDrag = useHandDrag(liveSelected, dropZone, (cards) => {
    props.clearError();
    void Promise.resolve(act({ type: 'DROP', cardIds: cards.map((c) => c.id) })).then((ok) => {
      if (ok) setSelected([]);
    });
  });
  const dragLabel = handDrag.drag ? dropLabel(view, handDrag.drag.cards) : null;

  if (view.phase === 'MATCH_END' && showFinal) return <>{props.matchEnd}</>;

  const opponents = opponentsInSeatOrder(view);
  // Phones: one row for up to 4 opponents, then a second row. Under 380 px, 5 or more go in
  // rows of 3, so each seat keeps room for its name.
  const mobileColumns = Math.min(opponents.length, 4);
  const narrowColumns = opponents.length >= 5 ? 3 : mobileColumns;
  const seat = (p: (typeof opponents)[number], className?: string) => (
    <Seat
      player={p}
      level={props.botLevels[p.id]}
      isTurn={playing && view.currentPlayerId === p.id}
      isDealer={view.dealerId === p.id}
      secondsLeft={view.currentPlayerId === p.id ? turnSecondsLeft : null}
      timerFraction={view.currentPlayerId === p.id ? turnFraction : null}
      {...(className ? { className } : {})}
      eliminationScore={view.config.eliminationScore}
      fourColor={fourColor}
      isWild={(card) => isWildIn(view, card)}
      note={props.seatNotes?.[p.id]}
      reaction={props.reactions?.shown[p.id]}
    />
  );
  const reactionText = props.reactions
    ? Object.entries(props.reactions.shown)
        .map(([id, r]) => {
          const who = id === view.you ? 'You' : view.players.find((p) => p.id === id)?.name;
          return who ? `${who}: ${REACTION_NAMES[r.emoji]}` : '';
        })
        .filter(Boolean)
        .join('. ')
    : '';
  const latest = log.at(-1);
  const latestText = latest ? logText(view, latest) : '';
  const scoreboard = (layout: 'drawer' | 'sheet') => (
    <Scoreboard view={view} log={log} layout={layout} />
  );

  return (
    <div className={`flex h-dvh overflow-hidden ${props.tableTheme === 'vip' ? 'felt-vip' : ''}`}>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-2 px-3 pt-safe">
          <Button variant="ghost" onClick={() => setLeaveOpen(true)}>
            Leave
          </Button>
          <p
            aria-live="polite"
            className="min-w-0 flex-1 truncate text-center text-sm text-text-muted"
          >
            <span className="numeric mr-2 font-semibold text-text">Round {view.roundNumber}</span>
            <LatestMove id={latest?.id} text={latestText} className="hidden sm:inline" />
          </p>
          {props.reactions && (
            <ReactionTray
              onReact={props.reactions.onReact}
              muted={props.reactions.muted}
              onMutedChange={props.reactions.onMutedChange}
            />
          )}
          <Button variant="ghost" className="md:hidden" onClick={() => setScoresOpen(true)}>
            Scores
          </Button>
          <Button
            variant="ghost"
            className="max-md:hidden"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen((o) => !o)}
          >
            {drawerOpen ? 'Hide scores' : 'Scores'}
          </Button>
        </header>
        <p className="truncate px-3 text-center text-xs text-text-muted sm:hidden">
          <LatestMove id={latest?.id} text={latestText} />
        </p>
        {props.notice && (
          <div className="flex justify-center px-3 pt-1" role="status">
            <Pill tone="danger" icon={<AlertIcon />}>
              {props.notice}
            </Pill>
          </div>
        )}

        <div className="relative flex min-h-0 flex-1 flex-col md:block">
          <div
            className="mx-auto grid w-full grid-cols-[repeat(var(--cols),minmax(0,7.5rem))] justify-center gap-1.5 px-2 pt-3 max-[379px]:grid-cols-[repeat(var(--cols-narrow),minmax(0,7.5rem))] md:hidden"
            style={{ '--cols': mobileColumns, '--cols-narrow': narrowColumns } as CSSProperties}
          >
            {opponents.map((p) => (
              <div key={p.id}>{seat(p, 'w-full')}</div>
            ))}
          </div>

          <div className="felt felt-rail relative m-2 flex min-h-48 flex-1 items-center justify-center rounded-[2rem] md:absolute md:inset-x-12 md:top-36 md:bottom-8 md:m-0 md:rounded-[50%]">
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
              dropZoneRef={dropZone}
              dropHint={
                dragLabel && handDrag.drag
                  ? {
                      text: dragLabel.matching
                        ? 'Release to match: no draw'
                        : `Release to ${dragLabel.text.charAt(0).toLowerCase()}${dragLabel.text.slice(1)}`,
                      matching: dragLabel.matching,
                      over: handDrag.drag.over,
                    }
                  : null
              }
            />
            {opponents.map((p, i) => (
              <div
                key={p.id}
                className="absolute hidden md:block"
                style={seatPosition(i, opponents.length)}
              >
                {seat(p, 'w-32')}
              </div>
            ))}
          </div>
        </div>

        {props.reactions && (
          <>
            <p aria-live="polite" className="sr-only">
              {reactionText}
            </p>
            {/* Your own reaction pops just above your hand. */}
            <div className="relative h-0">
              <ReactionBubble reaction={props.reactions.shown[view.you]} className="-top-3" />
            </div>
          </>
        )}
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
          timerFraction={yourTurn ? turnFraction : null}
          drag={handDrag}
          spectating={spectating}
          onSkipToEnd={props.skipToEnd}
          error={props.error}
        />
      </div>

      {drawerOpen && (
        // The drawer owns the height; the Moves list inside it is what scrolls.
        <aside className="hidden w-72 shrink-0 flex-col overflow-hidden border-l border-panel-border bg-panel p-4 md:flex">
          {/* The space opens at once (so the table doesn't reflow mid-animation); the contents
              slide in from the edge they live on. */}
          <motion.div
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
            className="h-full min-h-0"
          >
            {scoreboard('drawer')}
          </motion.div>
        </aside>
      )}

      <Modal open={scoresOpen} onClose={() => setScoresOpen(false)} title="Scores">
        {scoreboard('sheet')}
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

      {(view.phase === 'ROUND_END' || (view.phase === 'MATCH_END' && !showFinal)) &&
        resultRound > revealedRound && (
          <ShowReveal view={view} fourColor={fourColor} onDone={finishReveal} />
        )}

      {(view.phase === 'ROUND_END' || (view.phase === 'MATCH_END' && !showFinal)) &&
        resultRound <= revealedRound && (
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

/** The newest move, sliding up into place as each one arrives. */
function LatestMove({
  id,
  text,
  className = '',
}: {
  id: string | number | undefined;
  text: string;
  className?: string;
}) {
  return (
    <span className={`relative ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={id ?? 'none'}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
          className="inline-block"
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
