import { useState, type ReactNode } from 'react';
import { buildDeck, type Card as CardData, type Rank, type Suit } from '@least-count/engine';
import css from '../index.css?raw';
import { CONTRAST_PAIRS, contrastRatio, parseThemeColors } from '../theme/contrast';
import {
  AlertIcon,
  AnimatedNumber,
  Avatar,
  BotIcon,
  Button,
  Card,
  CARD_BACK_NAMES,
  CARD_BACKS,
  CheckIcon,
  ClockIcon,
  CrownIcon,
  HoldButton,
  Modal,
  Panel,
  Pill,
  Segmented,
  Spinner,
  StarIcon,
  ThinkingDots,
  TimerRing,
} from '../ui';
import { AVATARS } from '../ui/avatars';
import { Trophy } from '../ui/Trophy';

/** Design-system preview (open #/preview). Renders every token and component in every state. */
export default function Preview() {
  const [fourColor, setFourColor] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>(['0-S7']);
  const [score, setScore] = useState(42);
  const [held, setHeld] = useState(0);
  const [level, setLevel] = useState<'easy' | 'medium' | 'hard'>('medium');

  const deck = buildDeck(1);
  const find = (suit: Suit, rank: Rank) =>
    deck.find((c): c is CardData => c.kind === 'standard' && c.suit === suit && c.rank === rank)!;
  const joker = deck.find((c) => c.kind === 'joker')!;
  const ranks: Rank[] = [1, 2, 7, 10, 11, 12, 13];
  const hand = [find('S', 7), find('H', 7), find('C', 3), find('D', 12), joker, find('S', 10)];

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl sm:text-5xl">Least Count</h1>
          <p className="text-text-muted">Design system preview: “Emerald Royale”</p>
        </div>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-panel-border bg-panel px-4">
          <input
            type="checkbox"
            checked={fourColor}
            onChange={(e) => setFourColor(e.target.checked)}
            className="size-5 accent-primary"
          />
          Four-color deck
        </label>
      </header>

      <Section title="Cards">
        {(['S', 'H', 'D', 'C'] as const).map((suit) => (
          <Row key={suit}>
            {ranks.map((rank) => (
              <Card key={rank} card={find(suit, rank)} fourColor={fourColor} />
            ))}
          </Row>
        ))}
        <Row>
          <Labeled label="Printed joker">
            <Card card={joker} />
          </Labeled>
          <Labeled label="Open Joker rank (wild)">
            <Card card={find('H', 12)} wild fourColor={fourColor} />
          </Labeled>
          <Labeled label="Card back">
            <Card faceDown />
          </Labeled>
          <Labeled label="sm / md / lg">
            <div className="flex items-end gap-2">
              <Card card={find('D', 10)} size="sm" fourColor={fourColor} />
              <Card card={find('D', 10)} size="md" fourColor={fourColor} />
              <Card card={find('D', 10)} size="lg" fourColor={fourColor} />
            </div>
          </Labeled>
        </Row>
      </Section>

      <Section title="Card backs, avatars and trophy">
        <div className="flex flex-wrap items-end gap-4">
          {CARD_BACKS.map((back) => (
            <figure key={back} className="flex flex-col items-center gap-1 text-xs text-text-muted">
              <Card faceDown back={back} size="lg" />
              {CARD_BACK_NAMES[back]}
            </figure>
          ))}
          <Trophy className="w-20" />
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          {AVATARS.map((look, i) => (
            <Avatar key={look.name} index={i} label={look.name} className="size-12" />
          ))}
          <Avatar index={0} active className="size-12" label="Active" />
          <Avatar index={4} bot className="size-12" label="Bot" />
        </div>
      </Section>

      <Section title="On the felt">
        <div className="felt flex flex-col items-center gap-8 rounded-[3rem] px-4 py-8">
          <div className="flex items-center gap-6">
            <Labeled label="Closed" tone="light">
              <div className="relative">
                <Card faceDown className="absolute top-1 left-1" />
                <Card faceDown />
              </div>
            </Labeled>
            <Labeled label="Open pile" tone="light">
              <Card card={find('C', 4)} fourColor={fourColor} />
            </Labeled>
            <Labeled label="Open Joker" tone="light">
              <div className="flex h-[100px] items-center">
                <Card card={find('S', 12)} wild className="rotate-90" />
              </div>
            </Labeled>
          </div>
          <div className="flex flex-col items-center gap-4">
            <div className="flex -space-x-4 pt-3 sm:-space-x-2">
              {hand.map((card) => {
                const isSelected = selected.includes(card.id);
                return (
                  <button
                    key={card.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      setSelected((s) =>
                        isSelected ? s.filter((id) => id !== card.id) : [...s, card.id],
                      )
                    }
                    className="cursor-pointer rounded-lg"
                  >
                    <Card
                      card={card}
                      selected={isSelected}
                      wild={card.kind === 'joker' || (card.kind === 'standard' && card.rank === 12)}
                      fourColor={fourColor}
                    />
                  </button>
                );
              })}
            </div>
            <div className="flex gap-3">
              <Button disabled={selected.length === 0}>Drop</Button>
              <Button variant="primary" size="lg">
                Show
              </Button>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Buttons">
        <Row>
          <Button variant="primary" size="lg">
            Show
          </Button>
          <Button variant="primary">Create room</Button>
          <Button>Join room</Button>
          <Button variant="ghost">Rules</Button>
          <Button variant="danger" icon={<AlertIcon />}>
            Leave match
          </Button>
          <Button variant="primary" disabled>
            Disabled
          </Button>
        </Row>
      </Section>

      <Section title="Pills">
        <Row>
          <Pill tone="primary" icon={<ClockIcon />}>
            Your turn · 24s
          </Pill>
          <Pill tone="danger" icon={<AlertIcon />}>
            Bad Show +25
          </Pill>
          <Pill tone="danger" icon={<AlertIcon />}>
            Eliminated
          </Pill>
          <Pill tone="joker" icon={<StarIcon />}>
            Open Joker: Q
          </Pill>
          <Pill tone="valid" icon={<CheckIcon />}>
            Matching drop
          </Pill>
          <Pill icon={<BotIcon />}>Hard bot</Pill>
          <Pill icon={<CrownIcon />}>Host</Pill>
          <Pill>142 pts</Pill>
        </Row>
      </Section>

      <Section title="Panels and modal">
        <div className="grid gap-4 sm:grid-cols-2">
          <Panel>
            <h3 className="mb-2 text-xl">Room settings</h3>
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
              <dt className="text-text-muted">Show limit</dt>
              <dd>≤ 5</dd>
              <dt className="text-text-muted">Elimination</dt>
              <dd className="numeric">200</dd>
              <dt className="text-text-muted">Room code</dt>
              <dd className="numeric font-semibold tracking-[0.3em]">K7QXP</dd>
            </dl>
          </Panel>
          <Panel className="flex flex-col items-start gap-3">
            <Panel raised className="w-full text-sm text-text-muted">
              A raised panel sits inside a panel.
            </Panel>
            <Button variant="primary" onClick={() => setModalOpen(true)}>
              Open modal
            </Button>
          </Panel>
        </div>
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Round 3: Bad Show"
          actions={
            <>
              <Button variant="ghost" onClick={() => setModalOpen(false)}>
                Leave
              </Button>
              <Button variant="primary" onClick={() => setModalOpen(false)}>
                Next round
              </Button>
            </>
          }
        >
          <p className="text-text-muted">
            Asha called Show with 5, but Ravi had 3. Asha takes the penalty.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Pill tone="danger" icon={<AlertIcon />}>
              Asha +25
            </Pill>
            <Pill tone="valid" icon={<CheckIcon />}>
              Ravi +0
            </Pill>
          </div>
        </Modal>
      </Section>

      <Section title="Motion and feedback">
        <Panel className="flex flex-col gap-6">
          <Row>
            <Labeled label="Press and hold (0.75 s)">
              <HoldButton onConfirm={() => setHeld((n) => n + 1)} aria-label="Hold to confirm">
                Hold to Show
              </HoldButton>
            </Labeled>
            <Labeled label={`Confirmed ${held}×`}>
              <span className="numeric text-2xl font-bold">{held}</span>
            </Labeled>
            <Labeled label="Counts to a new value">
              <button
                type="button"
                onClick={() => setScore((s) => s + 25)}
                className="cursor-pointer rounded-xl bg-panel-raised px-4 py-2 transition-transform duration-150 ease-out active:scale-[0.97]"
              >
                <AnimatedNumber value={score} className="text-2xl font-bold" /> +25
              </button>
            </Labeled>
          </Row>
          <Row>
            {[1, 0.6, 0.25].map((f) => (
              <Labeled key={f} label={`Timer ${Math.round(f * 100)}%`}>
                <TimerRing fraction={f} urgent={f < 0.3} className="size-10" />
              </Labeled>
            ))}
            <Labeled label="Connecting">
              <Spinner />
            </Labeled>
            <Labeled label="Thinking">
              <ThinkingDots className="text-primary" />
            </Labeled>
          </Row>
          <Segmented
            label="Sliding selection"
            value={level}
            options={[
              { value: 'easy', label: 'Easy' },
              { value: 'medium', label: 'Medium' },
              { value: 'hard', label: 'Hard' },
            ]}
            onChange={setLevel}
            className="max-w-sm"
          />
          <div className="felt felt-rail h-24 rounded-[2rem]" aria-label="Table felt with rail" />
        </Panel>
      </Section>

      <Section title="Type">
        <Panel className="flex flex-col gap-2">
          <p className="font-display text-3xl font-extrabold">Bricolage Grotesque, headings</p>
          <p>Inter, body and UI text. The quick brown fox jumps over the lazy dog.</p>
          <p className="numeric text-2xl font-semibold">Tabular: 111 / 188 / 200</p>
          <p className="font-card text-3xl font-bold">Fraunces: A 7 10 J Q K</p>
        </Panel>
      </Section>

      <ContrastTable />
    </main>
  );
}

function ContrastTable() {
  const colors = parseThemeColors(css);
  return (
    <Section title="WCAG AA contrast">
      <Panel className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="text-text-muted">
            <tr>
              <th className="p-3 font-semibold">Sample</th>
              <th className="p-3 font-semibold">Pair</th>
              <th className="p-3 font-semibold">Use</th>
              <th className="p-3 text-right font-semibold">Ratio</th>
            </tr>
          </thead>
          <tbody className="numeric">
            {CONTRAST_PAIRS.map(({ fg, bg, min, use }) => {
              const ratio = contrastRatio(colors[fg]!, colors[bg]!);
              const pass = ratio >= min;
              return (
                <tr key={`${fg}/${bg}`} className="border-t border-panel-border">
                  <td className="p-2">
                    <span
                      className="inline-block rounded-md px-3 py-1 font-semibold"
                      style={{ color: colors[fg], background: colors[bg] }}
                    >
                      Aa 10
                    </span>
                  </td>
                  <td className="p-3">
                    {fg} on {bg}
                  </td>
                  <td className="p-3 text-text-muted">{use}</td>
                  <td className="p-3 text-right">
                    <span className={pass ? 'text-valid' : 'text-danger'}>
                      {pass ? (
                        <CheckIcon className="mr-1 inline" />
                      ) : (
                        <AlertIcon className="mr-1 inline" />
                      )}
                      {ratio.toFixed(2)} / {min}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>
    </Section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-2xl">{title}</h2>
      {children}
    </section>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-3">{children}</div>;
}

function Labeled({
  label,
  tone = 'muted',
  children,
}: {
  label: string;
  tone?: 'muted' | 'light';
  children: ReactNode;
}) {
  return (
    <figure className="flex flex-col items-center gap-2">
      {children}
      <figcaption className={`text-xs ${tone === 'light' ? 'text-text' : 'text-text-muted'}`}>
        {label}
      </figcaption>
    </figure>
  );
}
