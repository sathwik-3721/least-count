import { Button, Modal } from '../ui';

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
      <div className="flex max-h-[60dvh] flex-col gap-3 overflow-y-auto text-left text-text-muted">
        <p>
          <strong className="text-text">Goal:</strong> keep your points low. Each round, the cards
          left in your hand become your points. Reach the elimination score and you're out; the last
          player standing wins.
        </p>
        <p>
          <strong className="text-text">Card values:</strong> Ace 1, 2–10 face value, J Q K 10 each.
          The <span className="text-joker">Open Joker</span> is turned up at the start of each
          round: every card of its rank, and the printed jokers, are worth 0.
        </p>
        <p>
          <strong className="text-text">Your turn:</strong> drop one card, or several of the same
          rank. Then draw one: from the closed pile, or one of the cards the previous player just
          dropped.
        </p>
        <p>
          <strong className="text-text">Matching drop:</strong> if you drop the same rank the
          previous player just dropped (or the start card, on the first turn), you skip the draw and
          your hand shrinks.
        </p>
        <p>
          <strong className="text-text">Show:</strong> at the start of your turn, if your hand total
          is within the Show limit, call Show to end the round. If you have the lowest total, you
          score 0 and everyone else scores their hand. If anyone ties or beats you, it's a{' '}
          <span className="text-danger">Bad Show</span>: you take the penalty instead.
        </p>
      </div>
    </Modal>
  );
}
