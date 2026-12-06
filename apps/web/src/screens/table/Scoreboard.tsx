import type { PlayerView } from '@least-count/engine';
import type { LogEntry } from '@least-count/protocol';
import { RULE_FIELDS } from '../../game/rules';
import { logText } from '../../game/view';
import { AlertIcon } from '../../ui';

/** Scores, the recent-moves log and the house rules. A drawer on desktop, a modal on mobile. */
export function Scoreboard({ view, log }: { view: PlayerView; log: readonly LogEntry[] }) {
  const limit = view.config.eliminationScore;

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2">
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
                    {p.score}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-bg" aria-hidden>
                  <div
                    className={`h-full rounded-full ${share >= 0.8 ? 'bg-danger' : 'bg-primary'}`}
                    style={{ width: `${share * 100}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-lg">Moves</h3>
        <ol className="flex max-h-64 flex-col gap-1 overflow-y-auto text-sm">
          {[...log]
            .reverse()
            .slice(0, 25)
            .map((entry) => (
              <li
                key={entry.id}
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
              </li>
            ))}
        </ol>
      </section>

      <section className="flex flex-col gap-2">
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
