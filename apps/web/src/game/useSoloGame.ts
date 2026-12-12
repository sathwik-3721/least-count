import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getPlayerView, type Action, type EngineError } from '@least-count/engine';
import { NEXT_ROUND_SECONDS } from '@least-count/protocol';
import {
  applySoloAction,
  botDelay,
  finishMatchInstantly,
  HUMAN_ID,
  nextBotStep,
  soloHint,
  startNextRound,
  startSoloGame,
  type SoloGame,
  type SoloSetup,
} from './solo';
import { saveSoloMatch } from './storage';

function newSeed() {
  return Math.floor(Math.random() * 2 ** 31);
}

/**
 * Runs a solo match in the browser: the human acts through `act`, bots act on their own after a
 * short "thinking" delay, and timers fire TIMEOUT and NEXT_ROUND.
 *
 * Every change is saved to sessionStorage, so a refresh resumes the match (`restored`). A restored
 * match restarts the current turn's clock, so the timer doesn't fire the moment the page loads.
 */
export function useSoloGame(setup: SoloSetup, restored?: SoloGame | null) {
  const [game, setGame] = useState(() =>
    restored
      ? { ...restored, turnStartedAt: Date.now() }
      : startSoloGame(setup, newSeed(), Date.now()),
  );

  useEffect(() => saveSoloMatch(game), [game]);
  const [error, setError] = useState<EngineError | null>(null);
  /** Goes up on Play again, so the table can reset its own state. */
  const [matchNumber, setMatchNumber] = useState(1);
  // Every change goes through `update`, which keeps this ref in step with the state, so
  // callbacks and timers always see the latest game without re-subscribing.
  const gameRef = useRef(game);

  const view = useMemo(() => getPlayerView(game.state, HUMAN_ID), [game.state]);

  const update = useCallback((next: (g: SoloGame) => SoloGame) => {
    const updated = next(gameRef.current);
    gameRef.current = updated;
    setGame(updated);
  }, []);

  /** The human's move. Returns false (and sets `error`) if the engine rejects it. */
  const act = useCallback(
    (action: Action) => {
      const result = applySoloAction(gameRef.current, action, Date.now());
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      setError(null);
      update(() => result.game);
      return true;
    },
    [update],
  );

  /** What the Medium bot would do in your place (and counts the hint), or null if it's not your move. */
  const hint = useCallback(() => {
    const result = soloHint(gameRef.current);
    if (!result) return null;
    update(() => result.game);
    return result.action;
  }, [update]);

  const nextRound = useCallback(() => update((g) => startNextRound(g, Date.now())), [update]);
  const skipToEnd = useCallback(() => update((g) => finishMatchInstantly(g, Date.now())), [update]);
  const restart = useCallback(() => {
    setError(null);
    setMatchNumber((n) => n + 1);
    update(() => startSoloGame(setup, newSeed(), Date.now()));
  }, [setup, update]);

  // Bots: one step at a time, each after a thinking delay.
  useEffect(() => {
    const step = nextBotStep(game);
    if (!step) return;
    const timer = setTimeout(
      () => {
        if (gameRef.current !== game) return;
        const result = applySoloAction(step.game, step.action, Date.now());
        if (result.ok) update(() => result.game);
        else console.error(`Bot ${step.playerId} move rejected`, result.error);
      },
      botDelay(game, step.action, Date.now()),
    );
    return () => clearTimeout(timer);
  }, [game, update]);

  // The human's turn timer.
  const { turnTimerSeconds } = game.state.config;
  const humanTurn =
    game.state.currentPlayerId === HUMAN_ID &&
    (game.state.phase === 'AWAITING_ACTION' || game.state.phase === 'AWAITING_DRAW');
  useEffect(() => {
    if (!humanTurn || turnTimerSeconds === 0) return;
    const remaining = game.turnStartedAt + turnTimerSeconds * 1000 - Date.now();
    const timer = setTimeout(
      () => {
        const current = gameRef.current;
        if (current.turnStartedAt !== game.turnStartedAt) return;
        act({ type: 'TIMEOUT', playerId: HUMAN_ID });
      },
      Math.max(0, remaining),
    );
    return () => clearTimeout(timer);
  }, [humanTurn, turnTimerSeconds, game.turnStartedAt, act]);

  // The next-round countdown. It waits while the human has a re-entry decision to make.
  const roundEnded = game.state.phase === 'ROUND_END';
  const waitingForBots = roundEnded && nextBotStep(game) !== null;
  const countdownRunning = roundEnded && !view.canReenter && !waitingForBots;
  useEffect(() => {
    if (!countdownRunning) return;
    const remaining = game.turnStartedAt + NEXT_ROUND_SECONDS * 1000 - Date.now();
    const timer = setTimeout(nextRound, Math.max(0, remaining));
    return () => clearTimeout(timer);
  }, [countdownRunning, game.turnStartedAt, nextRound]);

  return {
    game,
    matchNumber,
    view,
    error,
    clearError: useCallback(() => setError(null), []),
    act,
    nextRound,
    hint,
    skipToEnd,
    restart,
    /** When the current turn (or round-end pause) began, for countdown displays. */
    turnStartedAt: game.turnStartedAt,
    countdownRunning,
  };
}
