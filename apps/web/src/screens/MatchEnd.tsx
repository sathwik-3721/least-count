import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import type { BotLevel, PlayerView } from '@least-count/engine';
import { AlertIcon, BotIcon, Confetti, CrownIcon, EASE_OUT, Panel } from '../ui';
import { ScoreHistory } from './table/ScoreHistory';

export interface MatchEndProps {
  view: PlayerView;
  bots: Readonly<Record<string, BotLevel>>;
  /** The buttons under the standings (they differ between solo and online play). */
  actions: ReactNode;
}

/** The winner and final standings. */
export function MatchEnd({ view, bots, actions }: MatchEndProps) {
  const winner = view.players.find((p) => p.id === view.winnerId);
  const youWon = view.winnerId === view.you;
  // Winner first, then the rest by score (lowest is best).
  const standings = [...view.players].sort(
    (a, b) => Number(b.id === view.winnerId) - Number(a.id === view.winnerId) || a.score - b.score,
  );

  return (
    <main className="felt flex min-h-dvh flex-col items-center justify-center gap-8 px-4 py-safe">
      {youWon && <Confetti />}
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', duration: 0.6, bounce: 0.25 }}
        className="flex flex-col items-center gap-3 text-center"
      >
        <motion.span
          initial={{ y: -16, rotate: -12, opacity: 0 }}
          animate={{ y: 0, rotate: 0, opacity: 1 }}
          transition={{ delay: 0.1, type: 'spring', duration: 0.6, bounce: 0.35 }}
        >
          <CrownIcon className="text-6xl text-primary" />
        </motion.span>
        <h1 className="text-4xl sm:text-5xl">{youWon ? 'You win!' : `${winner?.name} wins`}</h1>
        <p className="numeric text-text-muted">
          After {view.roundNumber} {view.roundNumber === 1 ? 'round' : 'rounds'}
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.35, ease: EASE_OUT }}
        className="w-full max-w-md"
      >
        <Panel>
          <h2 className="mb-3 text-xl">Final standings</h2>
          <ol className="flex flex-col gap-2">
            {standings.map((p, i) => (
              <motion.li
                key={p.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.3 + i * 0.06, duration: 0.3, ease: EASE_OUT }}
                className={`numeric relative flex items-center gap-3 overflow-hidden rounded-xl px-3 py-2 ${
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
                {p.id === view.winnerId && (
                  <motion.span
                    aria-hidden
                    initial={{ x: '-100%' }}
                    animate={{ x: '100%' }}
                    transition={{ delay: 0.6, duration: 1, ease: [0.77, 0, 0.175, 1] }}
                    className="pointer-events-none absolute inset-0 bg-linear-to-r from-transparent via-card-face/40 to-transparent"
                  />
                )}
              </motion.li>
            ))}
          </ol>
          <h2 className="mt-5 mb-2 text-xl">Score history</h2>
          <ScoreHistory view={view} />
        </Panel>
      </motion.div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5 + standings.length * 0.06, duration: 0.3 }}
        className="flex flex-wrap justify-center gap-3"
      >
        {actions}
      </motion.div>
    </main>
  );
}
