import { AnimatePresence, motion } from 'motion/react';
import type { PlayerView } from '@least-count/engine';
import type { LogEntry } from '@least-count/protocol';
import { RULE_FIELDS } from '../../game/rules';
import { logText } from '../../game/view';
import { Button, EASE_OUT } from '../../ui';
import { ScoreHistory } from './ScoreHistory';

export interface ScoreboardProps {
  view: PlayerView;
  log: readonly LogEntry[];
  /** Each player's avatar, for the Scores table. */
  avatars?: Readonly<Record<string, number>> | undefined;
  /**
   * `drawer`: fills a fixed-height column (desktop). Scores and House rules always show, and
   * Moves takes whatever height is left, scrolling inside itself.
   * `sheet`: inside a modal (phones), where Moves gets a fixed height instead.
   */
  layout?: 'drawer' | 'sheet';
  /** Opens How to play. Leave out and there's no button. */
  onShowRules?: (() => void) | undefined;
}

/** Scores, the recent-moves log and the house rules. A drawer on desktop, a modal on mobile. */
export function Scoreboard({ view, log, layout = 'sheet', avatars, onShowRules }: ScoreboardProps) {
  const limit = view.config.eliminationScore;
  const drawer = layout === 'drawer';
  // In the sheet, the dialog's title is already the h2.
  const Heading = drawer ? 'h2' : 'h3';

  return (
    <div className={`flex flex-col gap-5 ${drawer ? 'h-full min-h-0' : ''}`}>
      {/* The round-by-round table is the scoreboard: its Total column is everyone's score. */}
      <section className="flex shrink-0 flex-col gap-2">
        <Heading className="text-lg">
          Scores{' '}
          <span className="numeric text-sm font-normal text-text-muted">· out at {limit}</span>
        </Heading>
        <ScoreHistory view={view} avatars={avatars} />
      </section>

      <section className={`flex flex-col gap-2 ${drawer ? 'min-h-24 flex-1' : ''}`}>
        <Heading className="text-lg">Moves</Heading>
        <ol
          // Focusable, so the arrow keys can scroll it.
          tabIndex={0}
          aria-label="Moves"
          className={`scroll-fade flex flex-col gap-1 overflow-y-auto pb-4 text-sm [scrollbar-gutter:stable] ${drawer ? 'min-h-0 flex-1' : 'max-h-48'}`}
        >
          <AnimatePresence initial={false}>
            {[...log]
              .reverse()
              .slice(0, 25)
              .map((entry) => (
                <motion.li
                  key={entry.id}
                  layout="position"
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  className={
                    entry.tone === 'danger'
                      ? 'text-danger'
                      : entry.tone === 'show'
                        ? 'font-semibold text-primary'
                        : entry.tone === 'match'
                          ? 'text-valid'
                          : entry.tone === 'round'
                            ? 'text-joker'
                            : 'text-text-muted'
                  }
                >
                  {logText(view, entry)}
                </motion.li>
              ))}
          </AnimatePresence>
        </ol>
      </section>

      {/* Always visible: what the table is playing with matters every turn. */}
      <section className="flex shrink-0 flex-col gap-2 border-t border-panel-border pt-4">
        <div className="flex items-center justify-between gap-2">
          <Heading className="text-lg">House rules</Heading>
          {onShowRules && (
            <Button variant="ghost" onClick={onShowRules} className="-my-2 text-sm text-text-muted">
              How to play
            </Button>
          )}
        </div>
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm">
          {RULE_FIELDS.map((field) => (
            <div key={field.key} className="contents">
              <dt className="text-text-muted">{field.label}</dt>
              <dd className="numeric text-right">
                {field.options.find((o) => o.value === view.config[field.key])?.label}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
