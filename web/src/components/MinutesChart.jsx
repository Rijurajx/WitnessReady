import { useMemo, useState } from 'react';
import { clock, count, day } from '../lib/format.js';

const DAYS = 14;

/** Time practiced on each of the last 14 days. */
export function MinutesChart({ sessions }) {
  const [active, setActive] = useState(null);
  const days = useMemo(() => {
    const today = new Date();
    return Array.from({ length: DAYS }, (_, i) => {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (DAYS - 1 - i));
      const mine = sessions.filter((s) => new Date(s.startedAt).toDateString() === date.toDateString());
      return { date, ms: mine.reduce((sum, s) => sum + s.durationMs, 0), practices: mine.length };
    });
  }, [sessions]);
  const top = Math.max(5, Math.ceil(Math.max(...days.map((d) => d.ms)) / 60_000 / 5) * 5);
  const shown = days[active];
  return (
    <figure className="chart">
      <figcaption>
        <h2>Time practiced</h2>
        <span aria-live="polite">{shown ? `${day(shown.date)}: ${shown.practices ? `${clock(shown.ms)} in ${count(shown.practices, 'practice')}` : 'no practice'}` : 'Last 14 days, in minutes'}</span>
      </figcaption>
      <div className="chart-plot">
        <span className="chart-line" style={{ bottom: '100%' }}>{top}</span>
        <span className="chart-line" style={{ bottom: '50%' }}>{top / 2}</span>
        <div className="chart-bars" onPointerLeave={() => setActive(null)}>
          {days.map((d, i) => (
            <button
              key={d.date.getTime()}
              type="button"
              className={`${active === i ? 'is-active' : ''} ${i % 3 === 1 ? '' : 'no-label'}`}
              onPointerEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              aria-label={`${day(d.date)}: ${d.practices ? `${clock(d.ms)} in ${count(d.practices, 'practice')}` : 'no practice'}`}
            >
              <span className="bar" style={{ height: `${(d.ms / 60_000 / top) * 100}%`, animationDelay: `${i * 35}ms` }} />
              <small aria-hidden="true">{day(d.date)}</small>
            </button>
          ))}
        </div>
      </div>
    </figure>
  );
}
