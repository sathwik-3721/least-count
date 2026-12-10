import { useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { isWild, type PlayerView } from '@least-count/engine';
import { playerById } from '../../game/view';
import { AlertIcon, Card, CheckIcon, SPRING_SOFT } from '../../ui';

/** How long the reveal holds before the round-end modal opens. */
export const REVEAL_MS = 1500;

export interface ShowRevealProps {
  view: PlayerView;
  fourColor: boolean;
  onDone: () => void;
}

/**
 * The moment after someone calls Show: a banner, the caller's hand turning face-up with its
 * total, then everyone else's in turn, then a Good or Bad stamp. Tap or press any key to skip.
 * With reduced motion it's skipped and the round-end modal opens straight away.
 */
export function ShowReveal({ view, fourColor, onDone }: ShowRevealProps) {
  const reduce = useReducedMotion();
  const result = view.lastRoundResult;

  useEffect(() => {
    if (reduce || !result) {
      onDone();
      return;
    }
    const timer = setTimeout(onDone, REVEAL_MS);
    const skip = () => onDone();
    window.addEventListener('keydown', skip);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', skip);
    };
  }, [reduce, result, onDone]);

  if (reduce || !result) return null;

  const nameOf = (id: string) => (id === view.you ? 'You' : (playerById(view, id)?.name ?? ''));
  const good = result.outcome === 'good';
  const caller = result.players.find((p) => p.playerId === result.callerId);
  // The caller first, then everyone else in seat order.
  const rows = [
    ...(caller ? [caller] : []),
    ...result.players.filter((p) => p.playerId !== result.callerId),
  ];

  return (
    <motion.div
      role="status"
      aria-live="assertive"
      onClick={onDone}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-40 flex cursor-pointer flex-col items-center justify-center gap-4 bg-black/60 px-4 backdrop-blur-[2px] landscape-short:gap-2"
    >
      <motion.h2
        initial={{ opacity: 0, scale: 0.9, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={SPRING_SOFT}
        className="text-center text-4xl sm:text-5xl landscape-short:text-2xl"
      >
        {result.callerId === view.you
          ? 'You called Show!'
          : `${nameOf(result.callerId)} called Show!`}
      </motion.h2>

      <ul className="flex max-h-[60dvh] w-full max-w-lg flex-col gap-2 overflow-hidden landscape-short:grid landscape-short:max-h-[62dvh] landscape-short:max-w-3xl landscape-short:grid-cols-2 landscape-short:gap-1.5">
        {rows.map((p, i) => {
          const isCaller = p.playerId === result.callerId;
          const delay = isCaller ? 0.15 : 0.4 + (i - 1) * 0.07;
          return (
            <motion.li
              key={p.playerId}
              initial={{ opacity: 0, y: 6 }}
              animate={
                isCaller && !good
                  ? { opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] }
                  : { opacity: 1, y: 0 }
              }
              transition={{
                delay,
                duration: 0.25,
                x: { delay: 0.95, duration: 0.35 },
              }}
              className={`flex items-center gap-2 rounded-xl px-3 py-1.5 ${isCaller ? 'bg-panel-raised ring-2 ring-primary' : 'bg-panel/80'}`}
            >
              <span className="w-20 shrink-0 truncate text-sm font-semibold">
                {nameOf(p.playerId)}
              </span>
              <span className="flex min-w-0 flex-1 flex-wrap gap-1 [perspective:600px]">
                {p.hand.map((card, j) => (
                  <motion.span
                    key={card.id}
                    initial={{ rotateY: 90, opacity: 0 }}
                    animate={{ rotateY: 0, opacity: 1 }}
                    transition={{
                      delay: delay + j * 0.04,
                      duration: 0.25,
                      ease: [0.23, 1, 0.32, 1],
                    }}
                  >
                    <Card
                      card={card}
                      size="xs"
                      wild={isWild(card, result.openJoker, view.config.openJokerScope)}
                      fourColor={fourColor}
                    />
                  </motion.span>
                ))}
              </span>
              <span className="numeric w-8 text-right text-lg font-bold">{p.handTotal}</span>
            </motion.li>
          );
        })}
      </ul>

      <motion.div
        initial={{ opacity: 0, scale: 1.6, rotate: -8 }}
        animate={{ opacity: 1, scale: 1, rotate: -4 }}
        transition={{ delay: 0.85, type: 'spring', duration: 0.4, bounce: 0.3 }}
        className={`flex items-center gap-2 rounded-xl border-4 px-4 py-1 font-display text-3xl font-extrabold tracking-wide uppercase landscape-short:text-xl ${
          good ? 'border-valid text-valid' : 'border-danger text-danger'
        }`}
      >
        {good ? <CheckIcon /> : <AlertIcon />}
        {good ? 'Good Show' : `Bad Show +${caller?.points ?? ''}`}
      </motion.div>
    </motion.div>
  );
}
