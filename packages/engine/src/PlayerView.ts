import { handTotal } from './AutoScoreEngine';
import { canPlayerReenter, canShow, getPickableCards, getPlayer } from './LeastCountEngine';
import type { RuleConfig } from './RuleConfig';
import type {
  Card,
  DropGroup,
  GameState,
  Phase,
  PlayerId,
  PlayerStatus,
  RoundResult,
  StandardCard,
} from './types';

export interface PublicPlayer {
  readonly id: PlayerId;
  readonly name: string;
  readonly cardCount: number;
  /** Cards everyone saw this player take from the open pile and that they still hold. */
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
  readonly winnerId: PlayerId | null;
}

export function getPlayerView(state: GameState, playerId: PlayerId): PlayerView {
  const me = getPlayer(state, playerId);
  const isMyTurn = state.currentPlayerId === playerId;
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
      knownCards: p.knownCards,
      score: p.score,
      status: p.status,
      reentriesUsed: p.reentriesUsed,
    })),
    hand: me.hand,
    handTotal: handTotal(me.hand, state.round.openJoker, state.config),
    canShow: canShow(state, playerId),
    canReenter: canPlayerReenter(state, playerId),
    pickableCards: isMyTurn ? getPickableCards(state) : [],
    closedCount: state.round.closedPile.length,
    openPile: state.round.openPile,
    openJoker: state.round.openJoker,
    lastRoundResult: state.lastRoundResult,
    winnerId: state.winnerId,
  };
}
