import type { ReactNode } from 'react';
import type { Card as CardData, Rank, Suit } from '@least-count/engine';
import { Button, Card, Modal } from '../ui';

const card = (suit: Suit, rank: Rank): CardData => ({
  kind: 'standard',
  id: `ex-${suit}${rank}`,
  suit,
  rank,
});
const joker: CardData = { kind: 'joker', id: 'ex-JK' };

/** A row of example cards with a caption. Words between cards ("then", "vs") carry the meaning. */
function Example({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <figure className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
      <figcaption className="text-sm text-text">{caption}</figcaption>
    </figure>
  );
}

const Word = ({ children }: { children: ReactNode }) => (
  <span className="px-1 font-mono text-xs uppercase text-text-muted">{children}</span>
);

/** A short how-to-play for new players. The full rules are in plan.md §4. */
export function RulesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="How to play"
      actions={
        <Button variant="primary" onClick={onClose}>
          Got it
        </Button>
      }
    >
      <div className="scroll-fade flex max-h-[60dvh] flex-col gap-3 overflow-y-auto text-left text-text-muted">
        <p>
          <strong className="text-text">Goal:</strong> keep your points low. Each round, the cards
          left in your hand become your points. Reach the elimination score and you're out; the last
          player standing wins.
        </p>
        <p>
          <strong className="text-text">Card values:</strong> Ace 1, 2–10 face value, J Q K 10 each
          (by default). The <span className="text-joker">Open Joker</span> is turned up at the start
          of each round: every card of its rank, and the printed jokers, are worth 0.
        </p>
        <Example caption="1 + 7 + 10 = 18 points">
          <Card size="sm" card={card('S', 1)} />
          <Card size="sm" card={card('H', 7)} />
          <Card size="sm" card={card('C', 13)} />
        </Example>
        <Example caption="Open Joker 5: both worth 0 this round">
          <Card size="sm" card={card('D', 5)} />
          <Word>then</Word>
          <Card size="sm" card={card('S', 5)} wild />
          <Card size="sm" card={joker} wild />
        </Example>
        <p>
          <strong className="text-text">Your turn:</strong> drop one card, or several of the same
          rank. Then draw one: from the closed pile, or one of the cards the previous player just
          dropped.
        </p>
        <Example caption="Drop, then draw one">
          <Card size="sm" card={card('C', 9)} />
          <Word>then</Word>
          <Card size="sm" faceDown />
          <Word>or</Word>
          <Card size="sm" card={card('H', 4)} />
        </Example>
        <p>
          <strong className="text-text">Matching drop:</strong> if you drop the same rank the
          previous player just dropped (or the start card, on the first turn), you skip the draw and
          your hand shrinks.
        </p>
        <Example caption="Same rank: no draw, one card fewer">
          <Card size="sm" card={card('H', 8)} />
          <Word>you drop</Word>
          <Card size="sm" card={card('S', 8)} />
        </Example>
        <p>
          <strong className="text-text">Show:</strong> at the start of your turn, if your hand total
          is within the Show limit, call Show to end the round. If you have the lowest total, you
          score 0 and everyone else scores their hand. If anyone ties or beats you, it's a{' '}
          <span className="text-danger">Bad Show</span>: you take the penalty instead. The host can
          choose to let play continue on a tie.
        </p>
        <Example caption="3 vs 6, lowest total: Good Show, you score 0">
          <Card size="sm" card={card('D', 1)} />
          <Card size="sm" card={card('C', 2)} />
          <Word>vs</Word>
          <Card size="sm" card={card('S', 6)} />
        </Example>
      </div>
    </Modal>
  );
}
