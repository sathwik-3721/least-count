import { AnimatePresence, motion } from 'motion/react';
import type { PlayerView } from '@least-count/engine';
import type { LogEntry } from '@least-count/protocol';
import { RULE_FIELDS } from '../../game/rules';
import { logText } from '../../game/view';
import { AlertIcon, AnimatedNumber, EASE_OUT } from '../../ui';

export interface ScoreboardProps {
  view: PlayerView;
  log: readonly LogEntry[];
  /**
   * `drawer`: fills a fixed-height column (desktop). Scores and House rules always show, and
   * Moves takes whatever height is left, scrolling inside itself.
   * `sheet`: inside a modal (phones), where Moves gets a fixed height instead.
   */
  layout?: 'drawer' | 'sheet';
}

/** Scores, the recent-moves log and the house rules. A drawer on desktop, a modal on mobile. */
export function Scoreboard({ view, log, layout = 'sheet' }: ScoreboardProps) {
  const limit = view.config.eliminationScore;
  const drawer = layout === 'drawer';

  return (
    <div className={`flex flex-col gap-5 ${drawer ? 'h-full min-h-0' : ''}`}>
      <section className="flex shrink-0 flex-col gap-2">
        <h3 className="text-lg">
          Scores{' '}
          <span className="numeric text-sm font-normal text-text-muted">· out at {limit}</span>
        </h3>
        <ul className="flex flex-col gap-2">
          {view.players.map((p) => {
            const out = p.status === 'eliminated';
            const share = Math.min(1, p.score / limit);
            return (
              <li key={p.id} className={`flex flex-col gap-1 ${out ? 'opacity-60' : ''}`}>
                <div className="numeric flex items-center justify-between text-sm">
                  <span className="font-semibold">
                    {p.id === view.you ? `${p.name} (you)` : p.name}
                  </span>
                  <span className="flex items-center gap-1">
                    {out && <AlertIcon className="text-danger" title="Out" />}
                    <AnimatedNumber value={p.score} />
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-bg" aria-hidden>
                  <div
                    className={`h-full origin-left rounded-full transition-[transform,background-color] duration-500 ease-out ${share >= 0.8 ? 'bg-danger' : 'bg-primary'}`}
                    style={{ transform: `scaleX(${share})` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className={`flex flex-col gap-2 ${drawer ? 'min-h-24 flex-1' : ''}`}>
        <h3 className="text-lg">Moves</h3>
        <ol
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
        <h3 className="text-lg">House rules</h3>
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
