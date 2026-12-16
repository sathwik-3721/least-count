import { useEffect, useRef, type ReactNode } from 'react';
import { motion } from 'motion/react';
import type { BotLevel, PlayerView, PublicPlayer } from '@least-count/engine';
import { AlertIcon, AnimatedNumber, Avatar, BotIcon, Confetti, EASE_OUT, Panel } from '../ui';
import { Trophy } from '../ui/Trophy';
import { ScoreHistory } from './table/ScoreHistory';

export interface MatchEndProps {
  view: PlayerView;
  bots: Readonly<Record<string, BotLevel>>;
  /** Each player's avatar (AVATARS index). */
  avatars: Readonly<Record<string, number>>;
  /** The buttons under the standings (they differ between solo and online play). */
  actions: ReactNode;
}

/** The winner and final standings. */
export function MatchEnd({ view, bots, avatars, actions }: MatchEndProps) {
  const winner = view.players.find((p) => p.id === view.winnerId);
  const youWon = view.winnerId === view.you;
  // Winner first, then the rest by score (lowest is best).
  const standings = [...view.players].sort(
    (a, b) => Number(b.id === view.winnerId) - Number(a.id === view.winnerId) || a.score - b.score,
  );

  return (
    <main className="lounge flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-safe">
      {youWon && <Confetti />}
      {winner && (
        <WinnerPresentation
          winner={winner}
          avatar={avatars[winner.id] ?? 0}
          youWon={youWon}
          rounds={view.roundNumber}
        />
      )}

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.45, duration: 0.35, ease: EASE_OUT }}
        className="w-full max-w-md"
      >
        <Panel>
          <h2 className="mb-1 text-xl">Final standings</h2>
          <p className="mb-3 text-xs text-text-muted">Lowest score wins.</p>
          <ol className="flex flex-col gap-2">
            {standings.map((p, i) => {
              const won = p.id === view.winnerId;
              return (
                <motion.li
                  key={p.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.55 + i * 0.06, duration: 0.3, ease: EASE_OUT }}
                  className={`numeric flex items-center gap-3 rounded-xl border px-3 py-2 ${
                    won ? 'border-gold bg-gold/10' : 'border-transparent bg-panel-raised'
                  }`}
                >
                  <span className={`w-4 font-bold ${won ? 'text-gold' : 'text-text-muted'}`}>
                    {i + 1}
                  </span>
                  <Avatar index={avatars[p.id] ?? 0} bot={!!bots[p.id]} className="size-8" />
                  <span className="flex min-w-0 flex-1 items-center gap-2 font-semibold">
                    <span className="truncate">
                      {p.id === view.you ? `${p.name} (you)` : p.name}
                    </span>
                    {bots[p.id] && (
                      <span className="flex shrink-0 items-center gap-0.5 text-xs font-normal text-text-muted">
                        <BotIcon />
                        {bots[p.id]}
                      </span>
                    )}
                  </span>
                  {p.status === 'eliminated' && (
                    <AlertIcon title="Eliminated" className="text-danger" />
                  )}
                  <AnimatedNumber
                    value={p.score}
                    from={0}
                    delay={0.6 + i * 0.06}
                    className={`w-10 text-right font-bold ${won ? 'text-gold' : ''}`}
                  />
                </motion.li>
              );
            })}
          </ol>
          <h2 className="mt-5 mb-2 text-xl">Score history</h2>
          <ScoreHistory view={view} avatars={avatars} />
        </Panel>
      </motion.div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.7 + standings.length * 0.06, duration: 0.3 }}
        className="flex flex-wrap justify-center gap-3"
      >
        {actions}
      </motion.div>
    </main>
  );
}

/** The trophy drops in, then the winner's avatar settles under it in a soft gold glow. */
function WinnerPresentation({
  winner,
  avatar,
  youWon,
  rounds,
}: {
  winner: PublicPlayer;
  avatar: number;
  youWon: boolean;
  rounds: number;
}) {
  // The table is gone, and the keyboard focus with it: start here, so the result is read out.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <div className="relative flex flex-col items-center gap-2 text-center">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-10 left-1/2 size-72 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgb(229_184_92/0.22),transparent_65%)]"
      />
      <motion.div
        initial={{ y: -24, rotate: -10, opacity: 0 }}
        animate={{ y: 0, rotate: 0, opacity: 1 }}
        transition={{ type: 'spring', duration: 0.6, bounce: 0.35 }}
      >
        <Trophy className="w-16 sm:w-20" />
      </motion.div>
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.15, type: 'spring', duration: 0.5, bounce: 0.25 }}
      >
        <Avatar index={avatar} active className="size-20 sm:size-24" />
      </motion.div>
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, duration: 0.3, ease: EASE_OUT }}
      >
        <h1 ref={heading} tabIndex={-1} className="text-4xl outline-none sm:text-5xl">
          {youWon ? 'You win!' : `${winner.name} wins`}
        </h1>
        <p className="numeric mt-1 text-text-muted">
          {winner.score} {winner.score === 1 ? 'point' : 'points'} after {rounds}{' '}
          {rounds === 1 ? 'round' : 'rounds'}
        </p>
      </motion.div>
    </div>
  );
}
