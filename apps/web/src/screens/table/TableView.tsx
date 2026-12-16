import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  Action,
  BotLevel,
  Card as CardData,
  PlayerId,
  PlayerView,
  PublicPlayer,
} from '@least-count/engine';
import {
  cardsDealt,
  dealAnimationMs,
  type ClientAction,
  type LogEntry,
  type Reaction,
} from '@least-count/protocol';
import { REACTION_NAMES } from '../../game/reactions';
import type { TableOrientation, TableTheme } from '../../game/storage';
import { useGameFeedback } from '../../game/useGameFeedback';
import { useOrientationLock } from '../../game/useOrientationLock';
import { secondsLeft as secondsLeftOf, useNow } from '../../game/useNow';
import {
  drawnCardId,
  dropLabel,
  hintText,
  isOut,
  isWildIn,
  logText,
  opponentsInSeatOrder,
  tipFor,
  toggleSelection,
  type TipId,
} from '../../game/view';
import {
  AlertIcon,
  Button,
  CloseIcon,
  EASE_OUT,
  fractionLeft,
  HintIcon,
  Modal,
  Pill,
  RotateIcon,
} from '../../ui';
import { RulesModal } from '../RulesModal';
import { SoundToggle } from '../SoundToggle';
import { DealAnimation } from './DealAnimation';
import { Piles } from './Piles';
import { PlayerArea } from './PlayerArea';
import { ReactionBubble, ReactionTray } from './Reactions';
import { RoundEndModal, type RoundReady } from './RoundEndModal';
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
  /** Tick the cards in your hand that match the pile, on your turn. */
  matchMarks?: boolean;
  /** The cloth: Classic Felt (default) or VIP Lounge. Cards and controls look the same on both. */
  tableTheme?: TableTheme | undefined;
  /** "Your display": hold the table one way on phones, or follow the device (default). */
  orientation?: TableOrientation | undefined;
  botLevels: Readonly<Record<PlayerId, BotLevel>>;
  /** Each player's avatar (AVATARS index). */
  avatars: Readonly<Record<PlayerId, number>>;
  /** Online only: seats whose player is offline, or played by a stand-in bot. */
  seatNotes?: Readonly<Record<PlayerId, 'offline' | 'standIn'>>;
  /** When the current turn (or round-end pause) began, on this device's clock. */
  turnStartedAt: number;
  countdownRunning: boolean;
  /** Your move. Resolves to false if it was refused (the error shows in `error`). */
  act: (move: ClientAction) => boolean | Promise<boolean>;
  error: string | null;
  clearError: () => void;
  /** Solo: deal the next round now. Online: you're ready for it. */
  nextRound: () => void;
  /** Online only: who is ready for the next round. */
  ready?: RoundReady | undefined;
  /** Solo only: what the Medium bot would do in your place, or null when it's not your move. */
  hint?: (() => Action | null) | undefined;
  /** Solo only: finish the match instantly once you're out. */
  skipToEnd?: (() => void) | undefined;
  /** First-game tips: which ones this device has shown. Leave out for none. */
  tips?: { seen: readonly TipId[]; onSeen: (id: TipId) => void } | undefined;
  /** A banner above the table, e.g. "Reconnecting…". */
  notice?: string | null | undefined;
  leaveWarning: string;
  onLeave: () => void;
  /** Shown instead of the table once the match is over and the player asks for results. */
  matchEnd: ReactNode;
  /** Game sounds and vibration, with a toggle in the header. Leave out for silence. */
  sound?: { on: boolean; onChange: (on: boolean) => void } | undefined;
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
  const { view, log, fourColor } = props;
  const [selected, setSelected] = useState<CardData[]>([]);
  // A hint stays up until the view changes (any move, yours or a bot's).
  const [hint, setHint] = useState<{ view: PlayerView; text: string } | null>(null);
  const [showFinal, setShowFinal] = useState(false);
  const [scoresOpen, setScoresOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [leaveOpen, setLeaveOpen] = useState(false);
  // The turn whose "It's a tie" message was closed.
  const [tieSeen, setTieSeen] = useState('');
  const turn = `${view.roundNumber}:${view.turnNumber}`;
  // The last round whose Show reveal has played. Starts at the current result, so joining or
  // refreshing during a round-end goes straight to the modal.
  const resultRound = view.lastRoundResult?.roundNumber ?? 0;
  const [revealedRound, setRevealedRound] = useState(resultRound);
  const finishReveal = useCallback(() => setRevealedRound(resultRound), [resultRound]);
  const dropZone = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const orientation = useOrientationLock(props.orientation ?? 'auto');
  const [turnHintDismissed, setTurnHintDismissed] = useState(false);

  // The last round whose deal animation has played. A round dealt just now (its first turn still
  // lies ahead) gets the animation; joining or refreshing later in a round doesn't.
  const [dealtRound, setDealtRound] = useState(() =>
    props.turnStartedAt - Date.now() > dealAnimationMs(cardsDealt(view)) / 2
      ? view.roundNumber - 1
      : view.roundNumber,
  );
  const finishDeal = useCallback(() => setDealtRound(view.roundNumber), [view.roundNumber]);
  // A mid-round reshuffle (the closed pile grows) plays just the riffle.
  const [pileSeen, setPileSeen] = useState({ round: view.roundNumber, closed: view.closedCount });
  const [shuffles, setShuffles] = useState({ asked: 0, shown: 0 });
  if (pileSeen.round !== view.roundNumber || pileSeen.closed !== view.closedCount) {
    if (pileSeen.round === view.roundNumber && view.closedCount > pileSeen.closed) {
      setShuffles((s) => ({ ...s, asked: s.asked + 1 }));
    }
    setPileSeen({ round: view.roundNumber, closed: view.closedCount });
  }
  // The card you drew last, marked in your hand until your next drop (or the next round).
  const [drawn, setDrawn] = useState({
    round: view.roundNumber,
    hand: view.hand,
    cardId: null as string | null,
  });
  if (
    drawn.round !== view.roundNumber ||
    drawn.hand.length !== view.hand.length ||
    drawnCardId(drawn.hand, view.hand) !== null
  ) {
    setDrawn({
      round: view.roundNumber,
      hand: view.hand,
      cardId: drawn.round === view.roundNumber ? drawnCardId(drawn.hand, view.hand) : null,
    });
  }
  const finishShuffle = useCallback(() => setShuffles((s) => ({ ...s, shown: s.asked })), []);

  const playing = view.phase === 'AWAITING_ACTION' || view.phase === 'AWAITING_DRAW';
  const dealing = playing && view.roundNumber > dealtRound;
  const reshuffling = playing && !dealing && shuffles.asked > shuffles.shown;
  const yourTurn = playing && !dealing && view.currentPlayerId === view.you;
  const canSelect = yourTurn && view.phase === 'AWAITING_ACTION';
  // Selection only means something on your turn, and only for cards still in hand.
  const liveSelected = canSelect
    ? selected.filter((c) => view.hand.some((h) => h.id === c.id))
    : [];
  const spectating = playing && isOut(view);

  // Online: your move, until the server answers. Its cards dim at once, and further moves are
  // ignored (the ref catches a double tap before the next render).
  const [pending, setPending] = useState<ClientAction | null>(null);
  const pendingRef = useRef(false);

  const tips = props.tips;
  const tip = yourTurn && tips ? tipFor(view, tips.seen) : null;
  /** Your move. Making one while a tip is up means it has done its job. */
  const act = (move: ClientAction) => {
    if (pendingRef.current) return false;
    refocus.current = root.current?.contains(document.activeElement) ?? false;
    const result = props.act(move);
    if (typeof result !== 'boolean') {
      pendingRef.current = true;
      setPending(move);
      void result.finally(() => {
        pendingRef.current = false;
        setPending(null);
      });
    }
    if (tip) void Promise.resolve(result).then((ok) => ok && tips?.onSeen(tip.id));
    return result;
  };

  // Your move removes or disables the control that had the keyboard focus. Pass it on (to the pile
  // if you draw next, else to your hand), or a keyboard player starts again from the top.
  const refocus = useRef(false);
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    const active = document.activeElement;
    if (active && active !== document.body && !active.matches(':disabled')) return;
    const next =
      root.current?.querySelector<HTMLElement>('[data-deal-origin]:enabled') ??
      root.current?.querySelector<HTMLElement>('[data-hand]');
    next?.focus({ preventScroll: true });
  }, [view]);

  const timerSeconds = view.config.turnTimerSeconds;
  const now = useNow(playing && timerSeconds > 0);
  const turnSecondsLeft =
    playing && timerSeconds > 0 ? secondsLeftOf(props.turnStartedAt, timerSeconds, now) : null;
  const turnFraction =
    playing && timerSeconds > 0 ? fractionLeft(props.turnStartedAt, timerSeconds, now) : null;

  useGameFeedback({
    on: props.sound?.on ?? false,
    log,
    you: view.you,
    yourTurn,
    secondsLeft: yourTurn ? turnSecondsLeft : null,
  });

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
  // A phone held sideways: the first half of the table (from your left) goes up the left side,
  // the rest comes down the right.
  const leftSide = opponents.slice(0, Math.ceil(opponents.length / 2)).reverse();
  const rightSide = opponents.slice(Math.ceil(opponents.length / 2));
  const seat = (p: (typeof opponents)[number], className?: string, compact = false) => (
    <Seat
      compact={compact}
      player={p}
      avatar={props.avatars[p.id] ?? 0}
      level={props.botLevels[p.id]}
      isTurn={playing && !dealing && view.currentPlayerId === p.id}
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
    <Scoreboard
      view={view}
      log={log}
      layout={layout}
      avatars={props.avatars}
      onShowRules={() => {
        // One dialog at a time: the phone's Scores sheet makes way for the rules.
        setScoresOpen(false);
        setRulesOpen(true);
      }}
    />
  );

  return (
    <div
      ref={root}
      // A held Enter must not also press whatever gets the focus next.
      onKeyDown={(event) => {
        if (event.repeat && event.key === 'Enter') event.preventDefault();
      }}
      className={`flex h-dvh overflow-hidden px-safe ${props.tableTheme === 'vip' ? 'felt-vip' : ''}`}
    >
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-2 px-3 pt-safe landscape-short:pt-0 landscape-short:[&_button]:py-1.5">
          <Button variant="ghost" className="max-sm:px-2" onClick={() => setLeaveOpen(true)}>
            Leave
          </Button>
          <div className="min-w-0 flex-1 truncate text-center text-sm text-text-muted">
            <h1 className="numeric inline font-sans font-semibold tracking-normal text-text sm:mr-2">
              Round {view.roundNumber}
            </h1>
            <LatestMove id={latest?.id} text={latestText} className="hidden sm:inline" />
          </div>
          {/* Each move is read out once, on every layout. */}
          <p aria-live="polite" className="sr-only">
            {latestText}
          </p>
          {props.sound && (
            <SoundToggle
              on={props.sound.on}
              onChange={props.sound.onChange}
              className="max-sm:px-2"
            />
          )}
          {props.reactions && (
            <ReactionTray
              onReact={props.reactions.onReact}
              muted={props.reactions.muted}
              onMutedChange={props.reactions.onMutedChange}
            />
          )}
          <Button
            variant="ghost"
            className="max-sm:px-2 md:hidden landscape-short:inline-flex"
            onClick={() => setScoresOpen(true)}
          >
            Scores
          </Button>
          <Button
            variant="ghost"
            className="max-md:hidden landscape-short:hidden"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen((o) => !o)}
          >
            {drawerOpen ? 'Hide scores' : 'Scores'}
          </Button>
        </header>
        <p className="truncate px-3 text-center text-xs text-text-muted sm:hidden">
          <LatestMove id={latest?.id} text={latestText} />
        </p>
        {orientation.mismatch && !turnHintDismissed && (
          <OrientationHint
            landscape={props.orientation === 'landscape'}
            onLock={orientation.canLock ? orientation.lock : undefined}
            onDismiss={() => setTurnHintDismissed(true)}
          />
        )}
        {props.notice && (
          <div className="flex justify-center px-3 pt-1" role="status">
            <Pill tone="danger" icon={<AlertIcon />}>
              {props.notice}
            </Pill>
          </div>
        )}

        <div className="relative flex min-h-0 flex-1 flex-col md:block landscape-short:flex landscape-short:flex-row">
          <div
            className="mx-auto grid w-full grid-cols-[repeat(var(--cols),minmax(0,7.5rem))] justify-center gap-1.5 px-2 pt-3 max-[379px]:grid-cols-[repeat(var(--cols-narrow),minmax(0,7.5rem))] md:hidden landscape-short:hidden"
            style={{ '--cols': mobileColumns, '--cols-narrow': narrowColumns } as CSSProperties}
          >
            {opponents.map((p) => (
              <div key={p.id}>{seat(p, 'w-full')}</div>
            ))}
          </div>

          <SideSeats players={leftSide} render={(p) => seat(p, 'w-full', true)} />
          <div className="felt felt-rail relative m-2 flex min-h-48 flex-1 items-center justify-center rounded-[2rem] md:absolute md:inset-x-12 md:top-36 md:bottom-8 md:m-0 md:rounded-[50%] landscape-short:relative landscape-short:inset-auto landscape-short:m-1 landscape-short:min-h-0 landscape-short:rounded-[50%/40%]">
            <Piles
              view={view}
              fourColor={fourColor}
              dealing={dealing}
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
              pendingDraw={
                pending?.type !== 'DRAW'
                  ? null
                  : pending.source === 'open'
                    ? pending.cardId
                    : 'closed'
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
                className="absolute hidden md:block landscape-short:hidden"
                style={seatPosition(i, opponents.length)}
              >
                {seat(p, 'w-32')}
              </div>
            ))}
          </div>
          <SideSeats players={rightSide} render={(p) => seat(p, 'w-full', true)} />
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
        {/* Over the foot of the felt, so the table doesn't move when a tip comes and goes. */}
        <div role="status" className="pointer-events-none relative z-30 h-0">
          {tip && (
            <div className="absolute inset-x-3 bottom-1 flex justify-center">
              <TableTip key={tip.id} text={tip.text} onDismiss={() => tips?.onSeen(tip.id)} />
            </div>
          )}
        </div>
        <PlayerArea
          view={view}
          fourColor={fourColor}
          matchMarks={props.matchMarks ?? false}
          newCardId={drawn.cardId}
          pending={pending}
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
          dealing={dealing}
          spectating={spectating}
          onSkipToEnd={props.skipToEnd}
          error={props.error}
          hint={hint?.view === view ? hint.text : null}
          onHint={
            props.hint &&
            (() => {
              const action = props.hint?.();
              if (!action) return;
              props.clearError();
              if (action.type === 'DROP') {
                setSelected(view.hand.filter((c) => action.cardIds.includes(c.id)));
              }
              const text = hintText(view, action);
              setHint(text ? { view, text } : null);
            })
          }
        />
      </main>

      {drawerOpen && (
        // The drawer owns the height; the Moves list inside it is what scrolls.
        <aside className="hidden w-72 shrink-0 flex-col overflow-hidden border-l border-panel-border bg-panel p-4 md:flex landscape-short:hidden">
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

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />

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

      <Modal
        open={view.showTied && tieSeen !== turn}
        onClose={() => setTieSeen(turn)}
        title="It's a tie"
        actions={<Button onClick={() => setTieSeen(turn)}>Continue</Button>}
      >
        <p className="text-text-muted">
          Another player has the same total as you, so the round continues. Drop a card to carry on.
        </p>
      </Modal>

      {dealing && (
        <DealAnimation
          key={`deal-${view.roundNumber}`}
          view={view}
          mode="deal"
          rootRef={root}
          onDone={finishDeal}
        />
      )}
      {reshuffling && (
        <DealAnimation
          key={`shuffle-${shuffles.asked}`}
          view={view}
          mode="shuffle"
          rootRef={root}
          onDone={finishShuffle}
        />
      )}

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
            ready={props.ready}
            onReenter={() => void act({ type: 'REENTER' })}
            onSeeResults={() => setShowFinal(true)}
          />
        )}
    </div>
  );
}

/**
 * The player chose a way to hold the table, and the phone is held the other way. Where the
 * browser can lock the screen, a button does it (it needs a tap); otherwise it just asks.
 */
function OrientationHint({
  landscape,
  onLock,
  onDismiss,
}: {
  landscape: boolean;
  onLock: (() => void) | undefined;
  onDismiss: () => void;
}) {
  return (
    <div role="status" className="flex justify-center px-3 pt-1">
      <span className="flex items-center gap-2 rounded-full border border-panel-border bg-panel-raised py-0.5 pr-1 pl-3 text-xs font-semibold text-text">
        <RotateIcon className={`text-base ${landscape ? '' : 'rotate-90'}`} />
        {landscape
          ? 'Turn your phone sideways for landscape'
          : 'Turn your phone upright for portrait'}
        {onLock && (
          <button
            type="button"
            onClick={onLock}
            className="cursor-pointer rounded-full bg-primary px-2 py-0.5 text-on-primary transition-transform duration-150 ease-out active:scale-[0.97]"
          >
            Turn it for me
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="grid size-7 cursor-pointer place-items-center rounded-full text-text-muted transition-transform duration-150 ease-out hover:text-text active:scale-[0.97]"
        >
          <CloseIcon />
        </button>
      </span>
    </div>
  );
}

/** A first-game tip. It goes away for good when closed, or once you've made the move. */
function TableTip({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  return (
    <motion.p
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: EASE_OUT }}
      className="pointer-events-auto flex max-w-md items-center gap-2 rounded-2xl border border-gold bg-panel-raised py-1 pr-1 pl-3 text-left text-sm text-text shadow-card"
    >
      <HintIcon className="shrink-0 text-lg text-primary" />
      <span>
        <span className="sr-only">Tip: </span>
        {text}
      </span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Close tip"
        className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-text-muted transition-transform duration-150 ease-out hover:text-text active:scale-[0.97]"
      >
        <CloseIcon />
      </button>
    </motion.p>
  );
}

/** Phones held sideways: a column of compact seats down one side of the felt. */
function SideSeats({
  players,
  render,
}: {
  players: readonly PublicPlayer[];
  render: (p: PublicPlayer) => ReactNode;
}) {
  if (players.length === 0) return null;
  return (
    <div className="hidden w-32 shrink-0 flex-col justify-center gap-1 overflow-y-auto py-1 landscape-short:flex">
      {players.map((p) => (
        <div key={p.id}>{render(p)}</div>
      ))}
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
