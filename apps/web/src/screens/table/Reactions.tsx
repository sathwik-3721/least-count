import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { REACTION_SHOW_MS, REACTIONS, type Reaction } from '@least-count/protocol';
import { REACTION_NAMES } from '../../game/reactions';
import type { ShownReaction } from '../../net/useOnline';
import { Button, EASE_OUT, SmileIcon } from '../../ui';

/**
 * An emoji popping over a seat: it pops in (scale and fade, 200 ms), floats up, then fades out,
 * all within REACTION_SHOW_MS. The connection hook removes it after that. Under reduced motion it
 * simply appears and disappears.
 */
export function ReactionBubble({
  reaction,
  className = '',
}: {
  reaction: ShownReaction | undefined;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {reaction && (
        <motion.span
          // A new id replays the pop, even for the same emoji twice.
          key={reaction.id}
          aria-hidden
          initial={reduce ? false : { opacity: 0, scale: 0.6, y: 0 }}
          animate={
            reduce
              ? { opacity: 1 }
              : { opacity: [0, 1, 1, 0], scale: [0.6, 1, 1, 1], y: [0, 0, -12, -28] }
          }
          exit={{ opacity: 0, transition: { duration: reduce ? 0 : 0.1 } }}
          transition={
            reduce
              ? { duration: 0 }
              : { duration: REACTION_SHOW_MS / 1000, times: [0, 0.1, 0.75, 1], ease: EASE_OUT }
          }
          className={`pointer-events-none absolute left-1/2 z-30 -translate-x-1/2 grid size-11 place-items-center rounded-full border border-panel-border bg-panel-raised text-2xl leading-none shadow-card ${className}`}
        >
          {reaction.emoji}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

export interface ReactionTrayProps {
  onReact: (emoji: Reaction) => void;
  /** Other players' reactions are hidden. */
  muted: boolean;
  onMutedChange: (muted: boolean) => void;
}

/** The React button and its tray of six emojis, plus the switch to mute everyone else's. */
export function ReactionTray({ onReact, muted, onMutedChange }: ReactionTrayProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // Close on Escape or a press anywhere outside the tray.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <Button
        variant="ghost"
        aria-label="React"
        aria-expanded={open}
        aria-controls="reaction-tray"
        onClick={() => setOpen((o) => !o)}
        icon={<SmileIcon />}
        className="max-sm:px-3"
      >
        <span className="max-sm:hidden">React</span>
      </Button>
      <AnimatePresence>
        {open && (
          <motion.div
            id="reaction-tray"
            role="group"
            aria-label="Send a reaction"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.1 } }}
            transition={{ duration: 0.15, ease: EASE_OUT }}
            // Grows out of the button it belongs to.
            className="absolute top-full right-0 z-40 mt-1 flex w-max origin-top-right flex-col gap-2 rounded-2xl border border-panel-border bg-panel p-2 shadow-card"
          >
            <div className="grid grid-cols-6 gap-1 max-[379px]:grid-cols-3">
              {REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  aria-label={`Send ${REACTION_NAMES[emoji]}`}
                  onClick={() => {
                    onReact(emoji);
                    setOpen(false);
                  }}
                  className="grid size-12 cursor-pointer place-items-center rounded-xl text-2xl transition-[transform,background-color] duration-150 ease-out hover:bg-panel-raised active:scale-[0.97]"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <label className="flex min-h-10 cursor-pointer items-center gap-2 px-2 text-sm text-text-muted">
              <input
                type="checkbox"
                checked={muted}
                onChange={(e) => onMutedChange(e.target.checked)}
                className="size-4 accent-primary"
              />
              Mute other players' reactions
            </label>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
