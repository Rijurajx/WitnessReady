import { PEOPLE } from '../lib/people.js';

const TICKS = 44;
const LANES = ['employer', 'you', 'referee'];

/**
 * Who is talking, moment by moment. `turns` lists { who, from, to } in percent of the time shown.
 * Where the caller and Ms. Carter overlap, a band marks it.
 */
export function Turns({ turns, clash, caption }) {
  return (
    <figure className="turns">
      <div>
        {clash && <span className="turns-clash" key={clash.join()} style={{ left: `${clash[0]}%`, width: `${clash[1] - clash[0]}%` }} />}
        {LANES.map((who) => (
          <div key={who} className={`turns-lane ${PEOPLE[who].className}`}>
            <span>{PEOPLE[who].name}</span>
            <div aria-hidden="true">
              {Array.from({ length: TICKS }, (_, i) => {
                const at = ((i + 0.5) / TICKS) * 100;
                const on = turns.some((turn) => turn.who === who && at >= turn.from && at <= turn.to);
                const tall = 30 + Math.abs(Math.sin(i * 1.7 + LANES.indexOf(who)) * Math.sin(i * 0.53 + 1)) * 70;
                return <i key={i} className={on ? 'is-on' : ''} style={{ '--tall': `${tall}%`, '--wait': `${i * 14}ms` }} />;
              })}
            </div>
          </div>
        ))}
      </div>
      <figcaption aria-live="polite">{caption}</figcaption>
    </figure>
  );
}
