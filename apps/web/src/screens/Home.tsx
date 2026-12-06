import { useState } from 'react';
import { motion } from 'motion/react';
import { buildDeck } from '@least-count/engine';
import { Button, Card, Pill } from '../ui';
import { RulesModal } from './RulesModal';

const FAN = (() => {
  const deck = buildDeck(1);
  const pick = (id: string) => deck.find((c) => c.id === id)!;
  return [pick('0-S1'), pick('0-H2'), pick('0-JK1'), pick('0-D3'), pick('0-C1')];
})();

export function Home({ onPlaySolo }: { onPlaySolo: () => void }) {
  const [rulesOpen, setRulesOpen] = useState(false);

  return (
    <main className="felt flex min-h-dvh flex-col items-center justify-center gap-10 px-6 py-12 text-center">
      <div className="flex h-36 items-end justify-center" aria-hidden>
        {FAN.map((card, i) => (
          <motion.div
            key={card.id}
            initial={{ opacity: 0, y: 40, rotate: 0 }}
            animate={{ opacity: 1, y: Math.abs(i - 2) * 8, rotate: (i - 2) * 12 }}
            transition={{ delay: 0.08 * i, type: 'spring', stiffness: 220, damping: 20 }}
            className="-mx-3 origin-bottom"
          >
            <Card card={card} wild={card.kind === 'joker'} size="lg" />
          </motion.div>
        ))}
      </div>

      <div className="flex max-w-md flex-col gap-3">
        <h1 className="text-5xl sm:text-6xl">Least Count</h1>
        <p className="text-lg text-text-muted">
          The card game from Andhra Pradesh and Telangana. Get your hand as low as you can, then
          call Show.
        </p>
      </div>

      <div className="flex w-full max-w-xs flex-col gap-3">
        <Button variant="primary" size="lg" onClick={onPlaySolo}>
          Play vs bots
        </Button>
        <Button disabled aria-describedby="friends-soon">
          Play with friends
          <Pill className="ml-1" tone="neutral">
            <span id="friends-soon">Soon</span>
          </Pill>
        </Button>
        <Button variant="ghost" onClick={() => setRulesOpen(true)}>
          How to play
        </Button>
      </div>

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </main>
  );
}
