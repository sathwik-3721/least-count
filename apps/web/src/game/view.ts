import {
  cardLabel,
  isWild,
  rankKey,
  rankLabel,
  type Action,
  type Card,
  type PlayerId,
  type PlayerView,
  type PublicPlayer,
  type RoundResult,
} from '@least-count/engine';
import { formatLogEntry, freeAvatar, type LogEntry } from '@least-count/protocol';

/** Small read-only helpers over a PlayerView, for the table UI. */

/** Sorted by rank (A to K), printed jokers last. Keeps cards of one rank together. */
export function sortHand(cards: readonly Card[]): Card[] {
  const order = (c: Card) => {
    const key = rankKey(c);
    return key === 'JOKER' ? 99 : key;
  };
  const suit = (c: Card) => (c.kind === 'standard' ? 'SHDC'.indexOf(c.suit) : 0);
  return [...cards].sort((a, b) => order(a) - order(b) || suit(a) - suit(b));
}

export function isWildIn(view: PlayerView, card: Card): boolean {
  return isWild(card, view.openJoker, view.config.openJokerScope);
}

/** True if dropping these cards now is a matching drop (no draw). Mirrors the engine rule. */
export function isMatchingSelection(view: PlayerView, cards: readonly Card[]): boolean {
  const top = view.openPile.at(-1);
  const first = cards[0];
  return (
    view.phase === 'AWAITING_ACTION' &&
    first !== undefined &&
    top !== undefined &&
    rankKey(top.cards[0]!) === rankKey(first)
  );
}

/**
 * The card that joined your hand between two views of one round (a draw), or null if none did.
 * Dropping only removes cards, so it clears the mark.
 */
export function drawnCardId(before: readonly Card[], after: readonly Card[]): string | null {
  return after.find((c) => !before.some((b) => b.id === c.id))?.id ?? null;
}

/** Why a Show was bad, naming the lowest other hand: "Ravi had 3, you had 4: penalty +25." */
export function badShowText(view: PlayerView, result: RoundResult): string {
  const caller = result.players.find((p) => p.playerId === result.callerId)!;
  const others = result.players.filter((p) => p !== caller);
  const lowest = Math.min(...others.map((p) => p.handTotal));
  const nameOf = (id: PlayerId) =>
    id === view.you ? 'You' : (playerById(view, id)?.name ?? 'Someone');
  const names = others
    .filter((p) => p.handTotal === lowest)
    .map((p) => nameOf(p.playerId))
    .sort((a, b) => Number(b === 'You') - Number(a === 'You'));
  const who = new Intl.ListFormat('en').format(names);
  const callerName = caller.playerId === view.you ? 'you' : nameOf(caller.playerId);
  const what =
    lowest === caller.handTotal
      ? `${who} also had ${lowest}`
      : `${who} had ${lowest}, ${callerName} had ${caller.handTotal}`;
  return `${what}: penalty +${caller.points}.`;
}

/** First-game tips, one for each thing a turn can ask of you. Each shows until it's been seen. */
export const TIP_IDS = ['drop', 'draw', 'show'] as const;
export type TipId = (typeof TIP_IDS)[number];

/** The tip that fits this moment of your turn, or null if there's none or you've seen it. */
export function tipFor(
  view: PlayerView,
  seen: readonly TipId[],
): { id: TipId; text: string } | null {
  if (view.currentPlayerId !== view.you) return null;
  let id: TipId;
  let text: string;
  if (view.phase === 'AWAITING_DRAW') {
    id = 'draw';
    text = 'Take a low card from the open pile, or try your luck with the closed one.';
  } else if (view.phase !== 'AWAITING_ACTION') {
    return null;
  } else if (view.canShow) {
    id = 'show';
    // An empty-handed caller gets a Bad Show on a tie whatever the rule.
    const tieIsSafe = view.config.tiedShowContinues && view.hand.length > 0;
    text = `You can call Show. If anyone is ${tieIsSafe ? 'lower' : 'as low or lower'}, you get a penalty.`;
  } else {
    id = 'drop';
    text = 'Drop your highest cards first. Cards of the same rank can go together.';
  }
  return seen.includes(id) ? null : { id, text };
}

/** What the table is waiting for, in words: the line over your hand. */
export function turnStatus(view: PlayerView): string {
  if (isOut(view)) return "You're out. Watching the rest of the match.";
  if (view.currentPlayerId !== view.you) {
    const current = playerById(view, view.currentPlayerId);
    return current ? `${current.name} is playing…` : '';
  }
  if (view.phase === 'AWAITING_DRAW') {
    const from = playerById(view, view.openPile.at(-2)?.playerId ?? null)?.name;
    return from
      ? `Draw from the closed pile, or take one of ${from}'s cards`
      : 'Draw from the closed pile';
  }
  if (view.showTied) return 'It was a tie: drop a card to play on';
  if (view.hand.length === 0) return 'Your hand is empty: call Show';
  return view.canShow ? 'Your turn: drop, or call Show' : 'Your turn: tap or drag cards to drop';
}

/** A hint (solo) in words: the cards it picked are selected too, so the text names them. */
export function hintText(view: PlayerView, action: Action): string | null {
  const labels = (ids: readonly string[], from: readonly Card[]) =>
    from
      .filter((c) => ids.includes(c.id))
      .map(cardLabel)
      .join(' ');
  switch (action.type) {
    case 'SHOW':
      return 'Hint: call Show';
    case 'DROP':
      return `Hint: drop ${labels(action.cardIds, view.hand)}`;
    case 'DRAW':
      return action.source === 'closed'
        ? 'Hint: draw from the closed pile'
        : `Hint: take ${labels([action.cardId], view.pickableCards)} from the open pile`;
    default:
      return null;
  }
}

/** What the Drop button says for this selection, and whether it's a matching drop. */
export function dropLabel(
  view: PlayerView,
  cards: readonly Card[],
): { text: string; matching: boolean } {
  const first = cards[0];
  if (!first) return { text: 'Select cards to drop', matching: false };
  const what =
    cards.length === 1
      ? cardLabel(first)
      : `${cards.length} × ${first.kind === 'joker' ? 'Joker' : rankLabel(first.rank)}`;
  return isMatchingSelection(view, cards)
    ? { text: `Match ${what} · no draw`, matching: true }
    : { text: `Drop ${what}`, matching: false };
}

/** Cards in the hand of the same rank as the current selection, not yet picked. */
export function sameRankIds(hand: readonly Card[], selected: readonly Card[]): Set<string> {
  const first = selected[0];
  if (!first) return new Set();
  const picked = new Set(selected.map((c) => c.id));
  return new Set(
    hand.filter((c) => !picked.has(c.id) && rankKey(c) === rankKey(first)).map((c) => c.id),
  );
}

/**
 * Show needs a press-and-hold when there's no Show limit and the hand is over 10: a Bad Show is
 * likely there, so a stray tap shouldn't call it.
 */
export function showNeedsHold(view: PlayerView): boolean {
  return view.config.showLimit === 'any' && view.handTotal > 10;
}

/**
 * Tapping a card in the hand: toggles it if it's the same rank as the selection, otherwise
 * starts a new selection with just that card (a drop must be one rank).
 */
export function toggleSelection(selected: readonly Card[], card: Card): Card[] {
  if (selected.some((c) => c.id === card.id)) return selected.filter((c) => c.id !== card.id);
  const first = selected[0];
  return first && rankKey(first) === rankKey(card) ? [...selected, card] : [card];
}

export function playerById(view: PlayerView, id: PlayerId | null): PublicPlayer | undefined {
  return view.players.find((p) => p.id === id);
}

/** Opponents in seat order starting after you, so the table reads clockwise from your left. */
export function opponentsInSeatOrder(view: PlayerView): PublicPlayer[] {
  const me = view.players.findIndex((p) => p.id === view.you);
  return [...view.players.slice(me + 1), ...view.players.slice(0, me)];
}

/** A log entry as this player reads it ("You dropped 7♠" / "Ravi dropped 7♠"). */
export function logText(view: PlayerView, entry: LogEntry): string {
  return formatLogEntry(entry, view.you, (id) => playerById(view, id)?.name ?? 'Someone');
}

/** You're eliminated and can't come back this match: you can only watch. */
export function isOut(view: PlayerView): boolean {
  return playerById(view, view.you)?.status === 'eliminated' && !view.canReenter;
}

/**
 * The order cards leave the deck in a deal: one at a time round the table from the dealer's left,
 * `cardsPerPlayer` times, skipping anyone who is out. For the deal animation.
 */
export function dealOrder(view: PlayerView): PlayerId[] {
  const n = view.players.length;
  const dealer = view.players.findIndex((p) => p.id === view.dealerId);
  const inPlay: PlayerId[] = [];
  for (let i = 1; i <= n; i++) {
    const p = view.players[(dealer + i) % n];
    if (p && p.status !== 'eliminated') inPlay.push(p.id);
  }
  const order: PlayerId[] = [];
  for (let round = 0; round < view.config.cardsPerPlayer; round++) order.push(...inPlay);
  return order;
}

/** One player's round in the score history, or null if they sat it out (already out). */
export interface ScoreCell {
  readonly points: number;
  /** Their score after the round's points. */
  readonly scoreAfter: number;
  /** What happened, in words, from recorded data only: "Show", "Bad Show", "Out", "Back at 65". */
  readonly marks: readonly string[];
}

export interface ScoreRow {
  readonly id: PlayerId;
  readonly name: string;
  readonly you: boolean;
  readonly out: boolean;
  /** One per finished round, in order. */
  readonly cells: readonly (ScoreCell | null)[];
  /** The current score: the same number as the standings. */
  readonly total: number;
}

/** The round-by-round score table, straight from the engine's `roundHistory`. */
export function scoreHistory(view: PlayerView): { rounds: number[]; rows: ScoreRow[] } {
  const history = view.roundHistory;
  return {
    rounds: history.map((r) => r.roundNumber),
    rows: view.players.map((p) => ({
      id: p.id,
      name: p.name,
      you: p.id === view.you,
      out: p.status === 'eliminated',
      total: p.score,
      cells: history.map((r) => {
        const entry = r.players.find((e) => e.playerId === p.id);
        if (!entry) return null;
        const marks: string[] = [];
        if (r.callerId === p.id) marks.push(r.outcome === 'good' ? 'Show' : 'Bad Show');
        if (entry.eliminated) marks.push('Out');
        const back = r.reentries.find((e) => e.playerId === p.id);
        if (back) marks.push(`Back at ${back.score}`);
        return { points: entry.points, scoreAfter: entry.scoreAfter, marks };
      }),
    })),
  };
}

/**
 * Solo avatars: yours from your preferences, then each bot takes the lowest one still free, in
 * seat order. Worked out from the seats, so a refreshed match shows the same faces.
 */
export function soloAvatars(
  players: readonly { readonly id: PlayerId }[],
  you: PlayerId,
  yours: number,
): Record<PlayerId, number> {
  const taken = [yours];
  const avatars: Record<PlayerId, number> = {};
  for (const p of players) {
    if (p.id === you) avatars[p.id] = yours;
    else taken.push((avatars[p.id] = freeAvatar(taken)));
  }
  return avatars;
}
