import { useMemo, useState } from 'react';
import { clock, count, day } from '../lib/format.js';

const DAYS = 7;

/** Time practiced on each of the last seven days, as glass capsules that fill up. */
export function CapsuleChart({ sessions }) {
  const [active, setActive] = useState(null);
  const days = useMemo(() => {
    const today = new Date();
    return Array.from({ length: DAYS }, (_, i) => {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (DAYS - 1 - i));
      const mine = sessions.filter((s) => new Date(s.startedAt).toDateString() === date.toDateString());
      return { date, ms: mine.reduce((sum, s) => sum + s.durationMs, 0), practices: mine.length };
    });
  }, [sessions]);
  const top = Math.max(60_000, ...days.map((d) => d.ms));
  const words = (d) => `${day(d.date)}: ${d.practices ? `${clock(d.ms)} in ${count(d.practices, 'practice')}` : 'no practice'}`;
  return (
    <figure className="capsules">
      <figcaption>
        <h2>This week</h2>
        <span aria-live="polite">{active === null ? 'Minutes practiced' : words(days[active])}</span>
      </figcaption>
      <div onPointerLeave={() => setActive(null)}>
        {days.map((d, i) => (
          <button key={d.date.getTime()} type="button" className={active === i ? 'is-active' : ''} onPointerEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} aria-label={words(d)}>
            <span className="capsule">
              {d.ms > 0 && <span style={{ height: `${26 + (d.ms / top) * 74}%`, animationDelay: `${i * 60}ms` }}>{clock(d.ms)}</span>}
            </span>
            <small aria-hidden="true">{d.date.toLocaleDateString('en-US', { weekday: 'short' })}</small>
          </button>
        ))}
      </div>
    </figure>
  );
}
