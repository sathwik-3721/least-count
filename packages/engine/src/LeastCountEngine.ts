import { cardValue, handTotal, isWithinShowLimit, scoreShow } from './AutoScoreEngine';
import { buildDeck, deckCountFor, rankKey } from './deck';
import {
  MAX_PLAYERS,
  MAX_REENTRIES,
  MIN_PLAYERS,
  resolveRuleConfig,
  type RuleConfig,
} from './RuleConfig';
import { seedRng, shuffle, type RngState } from './rng';
import type {
  Action,
  ActionResult,
  Card,
  DropGroup,
  EngineErrorCode,
  GameState,
  PlayerId,
  PlayerRoundResult,
  PlayerState,
  RoundState,
  StandardCard,
} from './types';

// ---------------------------------------------------------------------------
// Match setup
// ---------------------------------------------------------------------------

export interface MatchSetup {
  /** Seat order. 2–8 players with unique ids. */
  readonly players: readonly { readonly id: PlayerId; readonly name: string }[];
  readonly config?: Partial<RuleConfig>;
  /** Any integer, or up to four uint32s (use four random ones online). The same seed and actions always replay the same match. */
  readonly seed: number | readonly number[];
  /** Who deals round 1. Defaults to the last seat, so the first seat plays first. */
  readonly firstDealerId?: PlayerId;
}

/**
 * Creates a match and deals round 1. The returned state is in AWAITING_ACTION.
 * @throws RangeError for an invalid player list or config.
 */
export function createMatch(setup: MatchSetup): GameState {
  const config = resolveRuleConfig(setup.config);
  const { players } = setup;
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    throw new RangeError(
      `A match needs ${MIN_PLAYERS}–${MAX_PLAYERS} players, got ${players.length}`,
    );
  }
  if (new Set(players.map((p) => p.id)).size !== players.length) {
    throw new RangeError('Player ids must be unique');
  }
  const dealerId = setup.firstDealerId ?? players[players.length - 1]!.id;
  if (!players.some((p) => p.id === dealerId)) {
    throw new RangeError(`firstDealerId ${dealerId} is not a player`);
  }

  const seated: PlayerState[] = players.map((p) => ({
    id: p.id,
    name: p.name,
    hand: [],
    knownCards: [],
    score: 0,
    status: 'active',
    reentriesUsed: 0,
  }));

  return dealRound(seated, config, dealerId, 1, seedRng(setup.seed));
}

/** Shuffles, deals, reveals the Open Joker and starts the open pile. */
function dealRound(
  players: readonly PlayerState[],
  config: RuleConfig,
  dealerId: PlayerId,
  roundNumber: number,
  rng: RngState,
): GameState {
  const active = players.filter((p) => p.status === 'active');
  let closedPile: Card[];
  [closedPile, rng] = shuffle(buildDeck(deckCountFor(active.length)), rng);

  // Deal one card at a time, starting left of the dealer.
  const hands = new Map<PlayerId, Card[]>(active.map((p) => [p.id, []]));
  const dealOrder = seatOrderFrom(players, dealerId);
  for (let i = 0; i < config.cardsPerPlayer; i++) {
    for (const id of dealOrder) hands.get(id)!.push(closedPile.pop()!);
  }

  // A printed joker can't be the Open Joker (it has no rank): tuck it under the deck and turn again.
  let openJoker = closedPile.pop()!;
  while (openJoker.kind === 'joker') {
    closedPile.unshift(openJoker);
    openJoker = closedPile.pop()!;
  }

  const startCard = closedPile.pop()!;

  const round: RoundState = {
    number: roundNumber,
    dealerId,
    closedPile,
    openPile: [{ playerId: null, cards: [startCard] }],
    openJoker,
    turnNumber: 1,
  };

  return {
    config,
    players: players.map((p) => ({ ...p, hand: hands.get(p.id) ?? [], knownCards: [] })),
    phase: 'AWAITING_ACTION',
    currentPlayerId: dealOrder[0]!,
    round,
    lastRoundResult: null,
    roundHistory: [],
    winnerId: null,
    rngState: rng,
  };
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

/** Applies one action. Never throws for a bad move: returns `{ ok: false, error }` instead. */
export function applyAction(state: GameState, action: Action): ActionResult {
  if (state.phase === 'MATCH_END') return fail('MATCH_OVER', 'The match is over');

  switch (action.type) {
    case 'SHOW':
      return turnCheck(state, action.playerId, 'AWAITING_ACTION') ?? show(state, action.playerId);
    case 'DROP':
      return (
        turnCheck(state, action.playerId, 'AWAITING_ACTION') ??
        drop(state, action.playerId, action.cardIds)
      );
    case 'DRAW':
      return (
        turnCheck(state, action.playerId, 'AWAITING_DRAW') ??
        (action.source === 'closed'
          ? drawClosed(state, action.playerId)
          : drawOpen(state, action.playerId, action.cardId))
      );
    case 'TIMEOUT':
      return turnCheck(state, action.playerId) ?? timeout(state, action.playerId);
    case 'REENTER':
      return reenter(state, action.playerId);
    case 'NEXT_ROUND':
      return nextRound(state);
  }
}

function turnCheck(
  state: GameState,
  playerId: PlayerId,
  phase?: GameState['phase'],
): ActionResult | null {
  if (!state.players.some((p) => p.id === playerId)) {
    return fail('UNKNOWN_PLAYER', `No player ${playerId}`);
  }
  if (state.phase === 'ROUND_END') return fail('WRONG_PHASE', 'The round is over');
  if (state.currentPlayerId !== playerId)
    return fail('NOT_YOUR_TURN', `It is not ${playerId}'s turn`);
  if (phase && state.phase !== phase) {
    return fail('WRONG_PHASE', `Expected ${phase}, but the game is in ${state.phase}`);
  }
  return null;
}

function show(state: GameState, callerId: PlayerId): ActionResult {
  if (isShowTied(state)) {
    return fail('SHOW_NOT_ALLOWED', 'Your Show was a tie, so drop a card to play on');
  }
  const caller = getPlayer(state, callerId);
  const total = handTotal(caller.hand, state.round.openJoker, state.config);
  if (!isWithinShowLimit(total, state.config.showLimit)) {
    return fail(
      'SHOW_NOT_ALLOWED',
      `Hand total ${total} is above the Show limit of ${state.config.showLimit}`,
    );
  }

  const inRound = state.players.filter((p) => p.status === 'active');
  const { outcome, entries } = scoreShow({
    callerId,
    hands: inRound.map((p) => ({ playerId: p.id, hand: p.hand })),
    openJoker: state.round.openJoker,
    config: state.config,
  });
  if (state.config.tiedShowContinues && caller.hand.length > 0) {
    const others = entries.filter((e) => e.playerId !== callerId);
    if (Math.min(...others.map((e) => e.handTotal)) === total) {
      return ok({ ...state, round: { ...state.round, tiedShowTurn: state.round.turnNumber } });
    }
  }
  const pointsById = new Map(entries.map((e) => [e.playerId, e]));

  const results: PlayerRoundResult[] = [];
  const players = state.players.map((p): PlayerState => {
    const entry = pointsById.get(p.id);
    if (!entry) return p; // eliminated earlier; sat this round out
    const scoreAfter = p.score + entry.points;
    const eliminated = scoreAfter >= state.config.eliminationScore;
    results.push({
      playerId: p.id,
      hand: p.hand,
      handTotal: entry.handTotal,
      points: entry.points,
      scoreAfter,
      eliminated,
    });
    return { ...p, score: scoreAfter, status: eliminated ? 'eliminated' : 'active' };
  });

  const ended: GameState = {
    ...state,
    players,
    phase: 'ROUND_END',
    currentPlayerId: null,
    lastRoundResult: {
      roundNumber: state.round.number,
      callerId,
      outcome,
      openJoker: state.round.openJoker,
      players: results,
    },
    roundHistory: [
      ...state.roundHistory,
      {
        roundNumber: state.round.number,
        callerId,
        outcome,
        players: results.map(({ playerId, points, scoreAfter, eliminated }) => ({
          playerId,
          points,
          scoreAfter,
          eliminated,
        })),
        reentries: [],
      },
    ],
  };

  // With one player left and nobody able to re-enter, the match is decided now.
  return ok(canMatchContinue(ended) ? ended : finishMatch(ended));
}

function drop(state: GameState, playerId: PlayerId, cardIds: readonly string[]): ActionResult {
  const player = getPlayer(state, playerId);
  if (player.hand.length === 0) {
    return fail('MUST_SHOW', 'Your hand is empty, so the only move is to call Show');
  }
  if (cardIds.length === 0) return fail('EMPTY_DROP', 'Choose at least one card to drop');
  if (new Set(cardIds).size !== cardIds.length) {
    return fail('DUPLICATE_CARD', 'The same card was listed twice');
  }

  const dropped: Card[] = [];
  for (const id of cardIds) {
    const card = player.hand.find((c) => c.id === id);
    if (!card) return fail('CARD_NOT_IN_HAND', `Card ${id} is not in your hand`);
    dropped.push(card);
  }
  const key = rankKey(dropped[0]!);
  if (dropped.some((c) => rankKey(c) !== key)) {
    return fail('MIXED_RANKS', 'Dropped cards must all be the same rank');
  }

  // Matching drop: same rank as the top of the open pile — the previous player's drop, or the
  // dealer's start card on the first turn of a round. Either way, no draw.
  const top = state.round.openPile[state.round.openPile.length - 1]!;
  const isMatch = rankKey(top.cards[0]!) === key;

  const dropSet = new Set(cardIds);
  const afterDrop: GameState = {
    ...state,
    players: replacePlayer(state.players, playerId, (p) => ({
      ...p,
      hand: p.hand.filter((c) => !dropSet.has(c.id)),
      knownCards: p.knownCards.filter((c) => !dropSet.has(c.id)),
    })),
    round: { ...state.round, openPile: [...state.round.openPile, { playerId, cards: dropped }] },
  };

  return ok(isMatch ? endTurn(afterDrop) : { ...afterDrop, phase: 'AWAITING_DRAW' });
}

function drawClosed(state: GameState, playerId: PlayerId): ActionResult {
  const { closedPile } = state.round;
  if (closedPile.length === 0) {
    return fail('CLOSED_PILE_EMPTY', 'The closed pile is empty; take the open card instead');
  }
  const card = closedPile[closedPile.length - 1]!;
  const next: GameState = {
    ...state,
    players: replacePlayer(state.players, playerId, (p) => ({ ...p, hand: [...p.hand, card] })),
    round: { ...state.round, closedPile: closedPile.slice(0, -1) },
  };
  return ok(endTurn(next));
}

function drawOpen(state: GameState, playerId: PlayerId, cardId: string): ActionResult {
  const pile = state.round.openPile;
  const groupIndex = pile.length - 2; // the drop just below the current player's own
  const group = pile[groupIndex];
  const card = group?.cards.find((c) => c.id === cardId);
  if (!group || !card) {
    return fail(
      'CARD_NOT_PICKABLE',
      `Card ${cardId} is not one of the previous player's dropped cards`,
    );
  }

  const remaining = group.cards.filter((c) => c.id !== cardId);
  const openPile: DropGroup[] = [
    ...pile.slice(0, groupIndex),
    ...(remaining.length > 0 ? [{ ...group, cards: remaining }] : []),
    pile[pile.length - 1]!,
  ];
  const next: GameState = {
    ...state,
    players: replacePlayer(state.players, playerId, (p) => ({
      ...p,
      hand: [...p.hand, card],
      knownCards: [...p.knownCards, card], // everyone saw this card go into the hand
    })),
    round: { ...state.round, openPile },
  };
  return ok(endTurn(next));
}

/**
 * The turn timer ran out. With an empty hand, the player calls Show. Otherwise they drop their
 * highest-scoring card (normal matching rules apply) and, if a draw is needed, draw from the
 * closed pile, or take the previous player's card if the closed pile is empty.
 */
function timeout(state: GameState, playerId: PlayerId): ActionResult {
  let current = state;
  if (current.phase === 'AWAITING_ACTION') {
    const { hand } = getPlayer(current, playerId);
    if (hand.length === 0) return show(current, playerId);
    const highest = highestValueCard(hand, current.round.openJoker, current.config);
    const dropped = drop(current, playerId, [highest.id]);
    if (!dropped.ok) return dropped;
    current = dropped.state;
  }
  if (current.phase !== 'AWAITING_DRAW') return ok(current);

  if (current.round.closedPile.length > 0) return drawClosed(current, playerId);
  const fallback = getPickableCards(current)[0];
  return fallback ? drawOpen(current, playerId, fallback.id) : ok(endTurn(current));
}

function reenter(state: GameState, playerId: PlayerId): ActionResult {
  if (state.phase !== 'ROUND_END')
    return fail('WRONG_PHASE', 'Re-entry is only allowed between rounds');
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return fail('UNKNOWN_PLAYER', `No player ${playerId}`);
  if (!canReenter(state, player)) {
    return fail('REENTRY_NOT_ALLOWED', `${player.name} can't re-enter`);
  }
  const score = reentryScore(state);
  return ok({
    ...state,
    players: replacePlayer(state.players, playerId, (p) => ({
      ...p,
      score,
      status: 'active',
      reentriesUsed: p.reentriesUsed + 1,
    })),
    // Re-entry happens between rounds: it belongs to the round just finished.
    roundHistory: state.roundHistory.map((r, i, all) =>
      i === all.length - 1 ? { ...r, reentries: [...r.reentries, { playerId, score }] } : r,
    ),
  });
}

function nextRound(state: GameState): ActionResult {
  if (state.phase !== 'ROUND_END') return fail('WRONG_PHASE', 'The round is still being played');
  const active = state.players.filter((p) => p.status === 'active');
  if (active.length <= 1) return ok(finishMatch(state));
  const dealerId = nextActiveAfter(state.players, state.round.dealerId);
  return ok({
    ...dealRound(state.players, state.config, dealerId, state.round.number + 1, state.rngState),
    lastRoundResult: state.lastRoundResult,
    roundHistory: state.roundHistory,
  });
}

// ---------------------------------------------------------------------------
// Turn helpers
// ---------------------------------------------------------------------------

/** Passes play to the next active player, reshuffling the open pile if the closed pile ran out. */
function endTurn(state: GameState): GameState {
  let { round, rngState } = state;
  if (round.closedPile.length === 0 && round.openPile.length > 1) {
    const top = round.openPile[round.openPile.length - 1]!;
    const toShuffle = round.openPile.slice(0, -1).flatMap((g) => g.cards);
    let closedPile: Card[];
    [closedPile, rngState] = shuffle(toShuffle, rngState);
    round = { ...round, closedPile, openPile: [top] };
  }
  return {
    ...state,
    phase: 'AWAITING_ACTION',
    currentPlayerId: nextActiveAfter(state.players, state.currentPlayerId!),
    round: { ...round, turnNumber: round.turnNumber + 1 },
    rngState,
  };
}

function finishMatch(state: GameState): GameState {
  const active = state.players.filter((p) => p.status === 'active');
  return {
    ...state,
    phase: 'MATCH_END',
    currentPlayerId: null,
    winnerId: active.length === 1 ? active[0]!.id : null,
  };
}

function canMatchContinue(state: GameState): boolean {
  const active = state.players.filter((p) => p.status === 'active').length;
  return active > 1 || state.players.some((p) => canReenter(state, p));
}

/** Whether `playerId` may send REENTER right now (between rounds, eliminated, re-entry left). */
export function canPlayerReenter(state: GameState, playerId: PlayerId): boolean {
  const player = state.players.find((p) => p.id === playerId);
  return state.phase === 'ROUND_END' && player !== undefined && canReenter(state, player);
}

function canReenter(state: GameState, player: PlayerState): boolean {
  return (
    state.config.reentry &&
    player.status === 'eliminated' &&
    player.reentriesUsed < MAX_REENTRIES &&
    state.players.some((p) => p.status === 'active')
  );
}

/** Highest score among active players: where a re-entering player starts. */
export function reentryScore(state: GameState): number {
  return Math.max(...state.players.filter((p) => p.status === 'active').map((p) => p.score));
}

/** First card with the highest value (ties go to the earliest card in hand). */
function highestValueCard(
  hand: readonly Card[],
  openJoker: StandardCard,
  config: RuleConfig,
): Card {
  return hand.reduce((best, card) =>
    cardValue(card, openJoker, config) > cardValue(best, openJoker, config) ? card : best,
  );
}

// ---------------------------------------------------------------------------
// Queries (used by the UI, the server and bots)
// ---------------------------------------------------------------------------

/** Ids of players in seat order, starting with the active player after `fromId`. */
function seatOrderFrom(players: readonly PlayerState[], fromId: PlayerId): PlayerId[] {
  const start = players.findIndex((p) => p.id === fromId);
  const order: PlayerId[] = [];
  for (let i = 1; i <= players.length; i++) {
    const p = players[(start + i) % players.length]!;
    if (p.status === 'active') order.push(p.id);
  }
  return order;
}

function nextActiveAfter(players: readonly PlayerState[], fromId: PlayerId): PlayerId {
  const next = seatOrderFrom(players, fromId)[0];
  if (next === undefined) throw new Error('No active players left');
  return next;
}

export function getPlayer(state: GameState, playerId: PlayerId): PlayerState {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) throw new Error(`No player ${playerId}`);
  return player;
}

export function getHandTotal(state: GameState, playerId: PlayerId): number {
  return handTotal(getPlayer(state, playerId).hand, state.round.openJoker, state.config);
}

/** Whether the current player's Show was turned down as a tie this turn, and they must now drop. */
export function isShowTied(state: GameState): boolean {
  return state.phase === 'AWAITING_ACTION' && state.round.tiedShowTurn === state.round.turnNumber;
}

/** Whether `playerId` may call Show right now. */
export function canShow(state: GameState, playerId: PlayerId): boolean {
  return (
    state.phase === 'AWAITING_ACTION' &&
    state.currentPlayerId === playerId &&
    !isShowTied(state) &&
    isWithinShowLimit(getHandTotal(state, playerId), state.config.showLimit)
  );
}

/**
 * Cards the current player may take from the open pile in AWAITING_DRAW: the previous player's
 * drop (or the dealer's start card on the first turn). Empty in any other phase.
 */
export function getPickableCards(state: GameState): readonly Card[] {
  if (state.phase !== 'AWAITING_DRAW') return [];
  return state.round.openPile[state.round.openPile.length - 2]?.cards ?? [];
}

/** True if dropping cards of this rank now would be a matching (no-draw) drop. */
export function isMatchingDrop(state: GameState, card: Card): boolean {
  const top = state.round.openPile[state.round.openPile.length - 1];
  return top !== undefined && rankKey(top.cards[0]!) === rankKey(card);
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

function replacePlayer(
  players: readonly PlayerState[],
  id: PlayerId,
  update: (p: PlayerState) => PlayerState,
): PlayerState[] {
  return players.map((p) => (p.id === id ? update(p) : p));
}

function ok(state: GameState): ActionResult {
  return { ok: true, state };
}

function fail(code: EngineErrorCode, message: string): ActionResult {
  return { ok: false, error: { code, message } };
}
