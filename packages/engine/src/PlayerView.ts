import { handTotal } from './AutoScoreEngine';
import {
  canPlayerReenter,
  canShow,
  getPickableCards,
  getPlayer,
  isShowTied,
} from './LeastCountEngine';
import type { RuleConfig } from './RuleConfig';
import type {
  Card,
  DropGroup,
  GameState,
  Phase,
  PlayerId,
  PlayerStatus,
  RoundResult,
  RoundSummary,
  StandardCard,
} from './types';

export interface PublicPlayer {
  readonly id: PlayerId;
  readonly name: string;
  readonly cardCount: number;
  /**
   * Cards everyone saw this player take from the open pile and that they still hold. For other
   * players this is empty unless the `showPickups` rule is on (or the view is a bot's).
   */
  readonly knownCards: readonly Card[];
  readonly score: number;
  readonly status: PlayerStatus;
  readonly reentriesUsed: number;
}

/**
 * Everything one player is allowed to see. This is the only game data the server sends to a
 * client. It never contains other players' cards, the closed pile's order, or the RNG state
 * (which would let a client predict every future card).
 */
export interface PlayerView {
  readonly you: PlayerId;
  readonly config: RuleConfig;
  readonly phase: Phase;
  readonly roundNumber: number;
  readonly turnNumber: number;
  readonly dealerId: PlayerId;
  readonly currentPlayerId: PlayerId | null;
  readonly players: readonly PublicPlayer[];
  readonly hand: readonly Card[];
  readonly handTotal: number;
  readonly canShow: boolean;
  /** Your Show this turn tied another player's total, so the round goes on. Only you are told here. */
  readonly showTied: boolean;
  /** True between rounds if you are eliminated and may still re-enter. */
  readonly canReenter: boolean;
  /** Cards you may take in AWAITING_DRAW (empty otherwise, or when it isn't your turn). */
  readonly pickableCards: readonly Card[];
  readonly closedCount: number;
  /** The open pile is face-up, so every drop is public. Last group = most recent. */
  readonly openPile: readonly DropGroup[];
  readonly openJoker: StandardCard;
  /** Revealed hands from the last Show. */
  readonly lastRoundResult: RoundResult | null;
  /** Every finished round, oldest first: public, like the scores. */
  readonly roundHistory: readonly RoundSummary[];
  readonly winnerId: PlayerId | null;
}

export interface PlayerViewOptions {
  /**
   * For bots: always include other players' picked-up cards, whatever `showPickups` says. A bot
   * saw those pickups like everyone else, and it never forgets them. Never set this for a view
   * sent to a person, or the hidden setting would leak through the network data.
   */
  readonly botMemory?: boolean;
}

export function getPlayerView(
  state: GameState,
  playerId: PlayerId,
  { botMemory = false }: PlayerViewOptions = {},
): PlayerView {
  const me = getPlayer(state, playerId);
  const isMyTurn = state.currentPlayerId === playerId;
  // Old saved configs have no showPickups field: treat that as off, the default.
  const pickupsVisible = state.config.showPickups === true || botMemory;
  return {
    you: playerId,
    config: state.config,
    phase: state.phase,
    roundNumber: state.round.number,
    turnNumber: state.round.turnNumber,
    dealerId: state.round.dealerId,
    currentPlayerId: state.currentPlayerId,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      cardCount: p.hand.length,
      knownCards: p.id === playerId || pickupsVisible ? p.knownCards : [],
      score: p.score,
      status: p.status,
      reentriesUsed: p.reentriesUsed,
    })),
    hand: me.hand,
    handTotal: handTotal(me.hand, state.round.openJoker, state.config),
    canShow: canShow(state, playerId),
    showTied: isMyTurn && isShowTied(state),
    canReenter: canPlayerReenter(state, playerId),
    pickableCards: isMyTurn ? getPickableCards(state) : [],
    closedCount: state.round.closedPile.length,
    openPile: state.round.openPile,
    openJoker: state.round.openJoker,
    lastRoundResult: state.lastRoundResult,
    roundHistory: state.roundHistory,
    winnerId: state.winnerId,
  };
}
