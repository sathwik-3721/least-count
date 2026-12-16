import { useLayoutEffect, useRef } from 'react';
import type { PlayerView } from '@least-count/engine';
import { scoreHistory } from '../../game/view';
import { AlertIcon, Avatar } from '../../ui';

/** Text colors for the marks. Each mark is also a word, so color never carries it alone. */
function markClass(mark: string): string {
  if (mark === 'Show') return 'text-primary';
  if (mark === 'Bad Show' || mark === 'Out') return 'text-danger';
  return 'text-joker';
}

/**
 * Round-by-round scores: one row per player (names stay put while the rounds scroll sideways),
 * each round's points over the running total, and a Total equal to the standings. In the Scores
 * drawer or sheet, and on the match-end screen. Sits on a `bg-panel` surface.
 */
export function ScoreHistory({
  view,
  avatars,
}: {
  view: PlayerView;
  /** Each player's avatar; leave out for names only. */
  avatars?: Readonly<Record<string, number>> | undefined;
}) {
  const { rounds, rows } = scoreHistory(view);
  // Lowest total still in the game leads (and wins at the end).
  const best = Math.min(...rows.filter((r) => !r.out).map((r) => r.total));
  const scroller = useRef<HTMLDivElement>(null);
  // Open on the latest rounds and the Total; earlier rounds are a scroll to the left.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [rounds.length]);
  return (
    <div className="flex flex-col gap-1">
      {/* Before the first Show it's just names and totals. */}
      {rounds.length > 0 && (
        <p className="text-xs text-text-muted">
          Points each round, then the running total. Lowest total wins.
        </p>
      )}
      <div
        ref={scroller}
        // Focusable, so the arrow keys can scroll it.
        tabIndex={0}
        role="group"
        aria-label="Score history"
        className="overflow-x-auto pb-1"
      >
        <table className="numeric border-separate border-spacing-0 text-sm">
          <caption className="sr-only">Round points and running totals</caption>
          <thead>
            <tr className="text-xs text-text-muted">
              <th scope="col" className="sticky left-0 bg-panel pr-3 text-left font-normal">
                Player
              </th>
              {rounds.map((n) => (
                <th key={n} scope="col" className="px-2 text-right font-normal">
                  <span aria-hidden>R{n}</span>
                  <span className="sr-only">Round {n}</span>
                </th>
              ))}
              <th scope="col" className="pl-2 text-right font-normal">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="align-top">
                <th
                  scope="row"
                  className="sticky left-0 max-w-28 truncate border-t border-panel-border bg-panel py-1.5 pr-3 text-left font-semibold"
                >
                  <span className="inline-flex items-center gap-1.5">
                    {avatars && <Avatar index={avatars[row.id] ?? 0} className="size-5" />}
                    {row.you ? `${row.name} (you)` : row.name}
                    {row.out && <AlertIcon className="text-danger" title="Out" />}
                  </span>
                </th>
                {row.cells.map((cell, i) =>
                  cell ? (
                    <td key={i} className="border-t border-panel-border px-2 py-1.5 text-right">
                      <div>+{cell.points}</div>
                      <div className="text-xs text-text-muted">{cell.scoreAfter}</div>
                      {cell.marks.map((mark) => (
                        <div
                          key={mark}
                          className={`text-xs font-semibold whitespace-nowrap ${markClass(mark)}`}
                        >
                          {mark}
                        </div>
                      ))}
                    </td>
                  ) : (
                    <td
                      key={i}
                      className="border-t border-panel-border px-2 py-1.5 text-right text-text-muted"
                    >
                      <span aria-hidden>—</span>
                      <span className="sr-only">Sat out</span>
                    </td>
                  ),
                )}
                <td
                  className={`border-t border-panel-border py-1.5 pl-2 text-right font-bold ${
                    row.total === best && !row.out ? 'text-primary' : ''
                  }`}
                >
                  {row.total}
                  {row.total === best && !row.out && <span className="sr-only"> (lowest)</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
