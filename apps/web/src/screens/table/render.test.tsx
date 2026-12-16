import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  chooseBotAction,
  DEFAULT_RULES,
  getPlayerView,
  seedRng,
  type PlayerView,
} from '@least-count/engine';
import {
  applySoloAction,
  HUMAN_ID,
  isHumanOut,
  settleBots,
  startNextRound,
  startSoloGame,
  type SoloGame,
} from '../../game/solo';
import { DEFAULT_PREFS } from '../../game/storage';
import { opponentsInSeatOrder, sortHand } from '../../game/view';
import { MatchEnd } from '../MatchEnd';
import { Piles } from './Piles';
import { PlayerArea, type PlayerAreaProps } from './PlayerArea';
import { RoundEndModal } from './RoundEndModal';
import { Scoreboard } from './Scoreboard';
import { Seat } from './Seat';
import { SoloSetup } from '../SoloSetup';
import { Home } from '../Home';

const noop = () => {};

/** Renders every table piece for the human's current view. Throws if any of them crash. */
function renderAll(game: SoloGame): string {
  const view = getPlayerView(game.state, HUMAN_ID);
  const parts = [
    <Piles key="p" view={view} fourColor onDrawClosed={noop} onTakeOpen={noop} />,
    <PlayerArea
      key="a"
      view={view}
      fourColor={false}
      selected={sortHand(view.hand).slice(0, 1)}
      onToggle={noop}
      onDrop={noop}
      onShow={noop}
      secondsLeft={12}
      spectating={isHumanOut(game)}
      onSkipToEnd={noop}
      error={null}
    />,
    <Scoreboard key="s" view={view} log={game.log} onShowRules={noop} />,
    ...opponentsInSeatOrder(view).map((p) => (
      <Seat
        key={p.id}
        player={p}
        avatar={0}
        level={game.bots[p.id]}
        isTurn={view.currentPlayerId === p.id}
        isDealer={view.dealerId === p.id}
        secondsLeft={3}
        eliminationScore={view.config.eliminationScore}
        fourColor={false}
        isWild={() => false}
      />
    )),
  ];
  if (view.phase === 'ROUND_END' || view.phase === 'MATCH_END') {
    parts.push(
      <RoundEndModal
        key="r"
        view={view}
        fourColor={false}
        endedAt={0}
        countdownRunning
        onNextRound={noop}
        onReenter={noop}
        onSeeResults={noop}
      />,
    );
  }
  if (view.phase === 'MATCH_END') {
    parts.push(
      <MatchEnd
        key="m"
        view={view}
        bots={game.bots}
        avatars={{}}
        actions={<button type="button">Play again</button>}
      />,
    );
  }
  return renderToStaticMarkup(<>{parts}</>);
}

describe('table rendering', () => {
  it('renders a whole match without crashing', () => {
    let game = startSoloGame(
      {
        name: 'Asha',
        bots: ['easy', 'medium', 'hard'],
        config: { ...DEFAULT_RULES, reentry: true },
      },
      5,
      0,
    );
    let rng = seedRng(1);
    const phases = new Set<string>();
    for (let i = 0; i < 20_000 && game.state.phase !== 'MATCH_END'; i++) {
      // Rendering is slow-ish, so render a sample: every phase change, and every 20th step.
      if (!phases.has(game.state.phase) || game.state.phase === 'ROUND_END' || i % 20 === 0) {
        renderAll(game);
      }
      phases.add(game.state.phase);
      const view = getPlayerView(game.state, HUMAN_ID);
      const decision = chooseBotAction(view, 'medium', rng);
      if (decision) {
        rng = decision.rng;
        const result = applySoloAction(game, decision.action, 0);
        if (!result.ok) throw new Error(result.error.message);
        game = result.game;
      } else if (game.state.phase === 'ROUND_END') {
        game = startNextRound(game, 0);
      } else {
        // One bot step at a time, so every intermediate state gets rendered.
        game = settleBots(game, 0, 1);
      }
    }
    const final = renderAll(game);
    expect(game.state.phase).toBe('MATCH_END');
    expect(final).toContain('Final standings');
    // The score history, in the Scores panel and at match end, reaches the last round.
    expect(final).toContain('Score history');
    expect(final).toMatch(/<button[^>]*>How to play<\/button>/);
    expect(final).toContain(`Round ${game.state.round.number}</span>`);
    expect([...phases]).toEqual(
      expect.arrayContaining(['AWAITING_ACTION', 'AWAITING_DRAW', 'ROUND_END']),
    );
  }, 60_000);

  it('marks drawn and matching cards, and says why Show is off', () => {
    const game = startSoloGame({ name: 'Asha', bots: ['easy'], config: DEFAULT_RULES }, 5, 0);
    const base = getPlayerView(game.state, HUMAN_ID);
    const [first, second] = base.hand;
    const render = (patch: Partial<PlayerView>, props: Partial<PlayerAreaProps> = {}) =>
      renderToStaticMarkup(
        <PlayerArea
          view={{ ...base, ...patch }}
          fourColor={false}
          selected={[]}
          onToggle={noop}
          onDrop={noop}
          onShow={noop}
          secondsLeft={null}
          spectating={false}
          error={null}
          {...props}
        />,
      );
    expect(render({}, { newCardId: first!.id })).toContain('just drawn');
    // An open pile showing a copy of a card in hand.
    const openPile = [{ playerId: null, cards: [second!] }];
    expect(render({ openPile }, { matchMarks: true })).toContain('matches the pile');
    expect(render({ openPile })).not.toContain('matches the pile');
    expect(render({}, { pending: { type: 'DROP', cardIds: [first!.id] } })).toContain(
      'brightness-60',
    );
    expect(render({})).not.toContain('brightness-60');
    expect(render({ handTotal: 12 })).toContain('7 over');
    expect(render({ handTotal: 5 })).toContain('low enough');
    expect(render({ handTotal: 5, showTied: true })).not.toContain('low enough');
    expect(render({}, { spectating: true })).toContain('Watching the rest of the match');
  });

  it('renders the home and setup screens', () => {
    expect(renderToStaticMarkup(<Home onPlaySolo={noop} onPlayOnline={noop} />)).toContain(
      'Play vs bots',
    );
    const html = renderToStaticMarkup(
      <SoloSetup
        initial={{ name: '', bots: ['easy', 'hard'], config: DEFAULT_RULES }}
        prefs={{ ...DEFAULT_PREFS, tableTheme: 'vip', orientation: 'landscape' }}
        onPrefsChange={noop}
        onStart={noop}
        onBack={noop}
      />,
    );
    expect(html).toContain('Ravi');
    expect(html).toContain('VIP Lounge');
    // Reactions are online only: solo setup doesn't offer to mute them.
    expect(html).not.toContain('emoji reactions');
    expect(html).toContain('Lakshmi');
    expect(html).toContain('Bad Show penalty');
  });
});
