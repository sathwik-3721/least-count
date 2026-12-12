import { useEffect, useState, type CSSProperties } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { buildDeck } from '@least-count/engine';
import type { SoloSetup } from '../game/solo';
import { useServerStatus, wakeServer, type ServerStatus } from '../net/health';
import { Button, Card, EASE_OUT, StatusDot, type StatusDotTone } from '../ui';
import { RulesModal } from './RulesModal';
import { SoundToggle } from './SoundToggle';

const FAN = (() => {
  const deck = buildDeck(1);
  const pick = (id: string) => deck.find((c) => c.id === id)!;
  return [pick('0-S1'), pick('0-H2'), pick('0-JK1'), pick('0-D3'), pick('0-C1')];
})();

/** When each fan card lands, in seconds: quick at first, then settling (not a fixed step). */
const FAN_DELAYS = [0, 0.06, 0.11, 0.15, 0.18];

const LEVEL_NAMES = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const;

/** "3 Medium bots", or "3 bots, mixed levels". */
function setupSummary(setup: SoloSetup): string {
  const n = setup.bots.length;
  const first = setup.bots[0];
  const same = first !== undefined && setup.bots.every((b) => b === first);
  const noun = n === 1 ? 'bot' : 'bots';
  return same ? `${n} ${LEVEL_NAMES[first]} ${noun}` : `${n} ${noun}, mixed levels`;
}

/** Fan tilt that follows the mouse, with a spring so it has weight. Mouse and trackpad only. */
function usePointerTilt() {
  const reduce = useReducedMotion();
  const pointer = useMotionValue(0);
  const smooth = useSpring(pointer, { stiffness: 120, damping: 18 });
  const rotate = useTransform(smooth, (v) => v * 4);
  const x = useTransform(smooth, (v) => v * 14);

  useEffect(() => {
    if (reduce || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const onMove = (event: PointerEvent) =>
      pointer.set((event.clientX / window.innerWidth) * 2 - 1);
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, [reduce, pointer]);

  return { rotate, x };
}

export interface HomeProps {
  onPlaySolo: () => void;
  onPlayOnline: () => void;
  /** The last solo setup, for a one-tap rematch. */
  lastSetup?: SoloSetup;
  onQuickDeal?: () => void;
  /** Leave out and there's no sound toggle. */
  sound?: boolean;
  onSoundChange?: (on: boolean) => void;
}

const SERVER_DOT: Record<ServerStatus, { tone: StatusDotTone; label: string }> = {
  online: { tone: 'ok', label: 'Server ready' },
  waking: { tone: 'pending', label: 'Waking server' },
  offline: { tone: 'down', label: 'Server offline' },
};

export function Home({
  onPlaySolo,
  onPlayOnline,
  lastSetup,
  onQuickDeal,
  sound,
  onSoundChange,
}: HomeProps) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const tilt = usePointerTilt();
  // Wake the (possibly sleeping) game server now, silently, so it's ready by the time someone
  // taps "Play with friends". Solo play never waits on it.
  useEffect(wakeServer, []);
  const server = SERVER_DOT[useServerStatus()];
  const enter = (delay: number) => ({
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { delay, duration: 0.4, ease: EASE_OUT },
  });

  return (
    <main className="lounge flex min-h-dvh flex-col items-center justify-center gap-10 px-6 py-safe text-center">
      <motion.div
        className="flex h-28 max-w-full items-end justify-center sm:h-36"
        style={{ rotate: tilt.rotate, x: tilt.x }}
        aria-hidden
      >
        {FAN.map((card, i) => {
          const rest = { y: Math.abs(i - 2) * 8 };
          return (
            <motion.div
              key={card.id}
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, ...rest }}
              whileHover={{
                y: rest.y - 14,
                transition: { type: 'spring', duration: 0.3, bounce: 0 },
              }}
              transition={{
                delay: FAN_DELAYS[i] ?? 0,
                type: 'spring',
                duration: 0.6,
                bounce: 0.15,
              }}
              className="-mx-3"
            >
              {/* The spread is CSS, so phones get smaller cards and a tighter fan (no JS
                  breakpoint): about 260 px wide there, against ~420 px from `sm`. */}
              <div
                className="origin-bottom rotate-[calc(var(--i)*8deg)] sm:rotate-[calc(var(--i)*12deg)]"
                style={{ '--i': i - 2 } as CSSProperties}
              >
                <Card
                  card={card}
                  wild={card.kind === 'joker'}
                  size="fluid"
                  className="w-18 sm:w-24"
                />
              </div>
            </motion.div>
          );
        })}
      </motion.div>

      <motion.div className="flex max-w-md flex-col gap-3" {...enter(0.3)}>
        {/* Ivory into champagne gold: both light, so the title reads the same on any screen. */}
        <h1 className="bg-linear-to-b from-text from-40% to-gold bg-clip-text font-serif text-5xl font-semibold tracking-[0.12em] text-transparent uppercase sm:text-6xl">
          Least Count
        </h1>
        <span aria-hidden className="mx-auto flex items-center gap-2">
          <span className="h-px w-12 bg-linear-to-r from-transparent to-gold" />
          <span className="size-1.5 rotate-45 bg-gold" />
          <span className="h-px w-12 bg-linear-to-l from-transparent to-gold" />
        </span>
        <p className="text-lg text-text-muted">
          Get your hand total as low as you can, then call Show.
        </p>
      </motion.div>

      <motion.div className="flex w-full max-w-xs flex-col gap-3" {...enter(0.42)}>
        <Button variant="primary" size="lg" onClick={onPlaySolo}>
          Play vs bots
        </Button>
        {lastSetup && onQuickDeal && (
          <Button variant="secondary" onClick={onQuickDeal} className="flex-col gap-0 py-1.5">
            <span>Deal again</span>
            <span className="text-xs font-normal text-text-muted">{setupSummary(lastSetup)}</span>
          </Button>
        )}
        <Button onClick={onPlayOnline}>Play with friends</Button>
        <StatusDot tone={server.tone} label={server.label} className="self-center" />
        <div className="flex justify-center gap-2">
          <Button variant="ghost" className="text-text-muted" onClick={() => setRulesOpen(true)}>
            How to play
          </Button>
          {sound !== undefined && onSoundChange && (
            <SoundToggle on={sound} onChange={onSoundChange} className="text-text-muted" />
          )}
        </div>
      </motion.div>

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </main>
  );
}
