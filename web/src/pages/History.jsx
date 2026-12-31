import { Skeleton } from '../components/Loader.jsx';
import { PracticeRow } from '../components/PracticeRow.jsx';
import { Voice } from '../components/Voice.jsx';
import { Button, Glass, LoadError, Rise } from '../components/ui.jsx';
import { useLoad } from '../lib/api.js';
import { clock } from '../lib/format.js';
import { PEOPLE, STAGES } from '../lib/people.js';
import { useScene } from '../lib/scene.js';

export function History() {
  const { data, error, loading, reload } = useLoad('/sessions');
  useScene('desk');
  return (
    <div className="page">
      <title>History | WitnessReady</title>
      <header className="page-top">
        <div>
          <Rise as="h1">History</Rise>
          <p>Browser practices you did while signed in. We keep the case, dates, times and counts, never your words.</p>
        </div>
        {data?.sessions.length > 0 && <Button to="/practice" arrow>Start a hearing</Button>}
      </header>
      {error && <LoadError error={error} retry={reload} />}
      {loading && <><Skeleton height={140} radius={44} /><div className="pair"><Skeleton height={400} radius={44} /><Skeleton height={400} radius={44} /></div></>}
      {data?.sessions.length === 0 && (
        <div className="pair">
          <Glass className="panel empty">
            <Voice count={5} />
            <h2>No practices yet</h2>
            <p>A practice appears here once you reach the referee’s first question.</p>
            <Button to="/practice" arrow>Start a hearing</Button>
          </Glass>
          <Glass className="panel" delay={0.08}>
            <header className="panel-head"><h2>What you’ll see here</h2></header>
            <ul className="points">{KEPT.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ul>
          </Glass>
        </div>
      )}
      {data?.sessions.length > 0 && <Practices sessions={data.sessions} />}
    </div>
  );
}

const KEPT = [
  ['Which case, when and how long', 'The case, the date of each practice and the time you spent in each part.'],
  ['How far you got', 'Whether you finished, and the last part you reached.'],
  ['Speaking over the witness', 'How many times you cut in while the employer’s witness was testifying.'],
];
// A practice is saved from the referee’s first question on, so everyone has reached the parts before that.
const PARTS = STAGES.slice(STAGES.findIndex((s) => s.id === 'account'), STAGES.findIndex((s) => s.id === 'retry') + 1);

function Practices({ sessions }) {
  const total = sessions.length;
  return (
    <>
      <Glass as="dl" className="panel figures">
        <div><dt>Practices</dt><dd>{total}</dd></div>
        <div><dt>Finished</dt><dd>{sessions.filter((s) => s.completed).length}</dd></div>
        <div><dt>Time practiced</dt><dd>{clock(sessions.reduce((sum, s) => sum + s.durationMs, 0))}</dd></div>
      </Glass>
      <div className="pair is-loose">
        <Glass as="section" className="panel" delay={0.08}>
          <header className="panel-head"><h2>Every practice</h2></header>
          <ul className="rows">{sessions.map((s) => <PracticeRow key={s.id} session={s} />)}</ul>
        </Glass>
        <Glass as="section" className="panel is-sticky" delay={0.16}>
          <header className="panel-head"><h2>How far you get</h2><span>{total === 1 ? 'In 1 practice' : `Across ${total} practices`}</span></header>
          <ol className="timeline is-compact">
            {PARTS.map(({ id, name, who }, i) => {
              const reached = sessions.filter((s) => s.stages.some(({ stage }) => stage === id)).length;
              return (
                <li key={id} className={PEOPLE[who].className}>
                  <span>{name}</span>
                  <span className="timeline-track">{reached > 0 && <i style={{ width: `${(reached / total) * 100}%`, animationDelay: `${i * 50}ms` }} />}</span>
                  <span className="row-time" aria-label={`${reached} of ${total}`}>{reached}</span>
                </li>
              );
            })}
          </ol>
        </Glass>
      </div>
    </>
  );
}
