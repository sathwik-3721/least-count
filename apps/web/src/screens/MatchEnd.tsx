import { motion } from 'motion/react';
import type { BotLevel, PlayerView } from '@least-count/engine';
import { AlertIcon, BotIcon, Button, CrownIcon, Panel } from '../ui';

export interface MatchEndProps {
  view: PlayerView;
  bots: Readonly<Record<string, BotLevel>>;
  onPlayAgain: () => void;
  onChangeSetup: () => void;
  onHome: () => void;
}

/** The winner and final standings. */
export function MatchEnd({ view, bots, onPlayAgain, onChangeSetup, onHome }: MatchEndProps) {
  const winner = view.players.find((p) => p.id === view.winnerId);
  const youWon = view.winnerId === view.you;
  // Winner first, then the rest by score (lowest is best).
  const standings = [...view.players].sort(
    (a, b) => Number(b.id === view.winnerId) - Number(a.id === view.winnerId) || a.score - b.score,
  );

  return (
    <main className="felt flex min-h-dvh flex-col items-center justify-center gap-8 px-4 py-10">
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 200, damping: 14 }}
        className="flex flex-col items-center gap-3 text-center"
      >
        <CrownIcon className="text-6xl text-primary" />
        <h1 className="text-4xl sm:text-5xl">{youWon ? 'You win!' : `${winner?.name} wins`}</h1>
        <p className="numeric text-text-muted">
          After {view.roundNumber} {view.roundNumber === 1 ? 'round' : 'rounds'}
        </p>
      </motion.div>

      <Panel className="w-full max-w-md">
        <h2 className="mb-3 text-xl">Final standings</h2>
        <ol className="flex flex-col gap-2">
          {standings.map((p, i) => (
            <li
              key={p.id}
              className={`numeric flex items-center gap-3 rounded-xl px-3 py-2 ${
                p.id === view.winnerId ? 'bg-primary text-on-primary' : 'bg-panel-raised'
              }`}
            >
              <span className="w-5 font-bold">{i + 1}</span>
              <span className="flex flex-1 items-center gap-2 font-semibold">
                {p.id === view.you ? `${p.name} (you)` : p.name}
                {bots[p.id] && (
                  <span className="flex items-center gap-0.5 text-xs font-normal opacity-80">
                    <BotIcon />
                    {bots[p.id]}
                  </span>
                )}
              </span>
              {p.status === 'eliminated' && (
                <AlertIcon
                  title="Eliminated"
                  className={p.id === view.winnerId ? '' : 'text-danger'}
                />
              )}
              <span className="w-10 text-right font-bold">{p.score}</span>
            </li>
          ))}
        </ol>
      </Panel>

      <div className="flex flex-wrap justify-center gap-3">
        <Button variant="primary" size="lg" onClick={onPlayAgain}>
          Play again
        </Button>
        <Button onClick={onChangeSetup}>Change setup</Button>
        <Button variant="ghost" onClick={onHome}>
          Home
        </Button>
      </div>
    </main>
  );
}
