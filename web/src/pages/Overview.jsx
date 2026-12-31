import { Link } from 'react-router';
import { CapsuleChart } from '../components/CapsuleChart.jsx';
import { Skeleton } from '../components/Loader.jsx';
import { PracticeRow } from '../components/PracticeRow.jsx';
import { Voice } from '../components/Voice.jsx';
import { Button, Glass, LoadError, Rise } from '../components/ui.jsx';
import { useAccount } from '../lib/account.jsx';
import { useLoad } from '../lib/api.js';
import { clock } from '../lib/format.js';
import { STAGES } from '../lib/people.js';
import { useScene } from '../lib/scene.js';
import { CASES } from '../../../src/cases/index.js';

const heardEmployer = (session) => session.stages.some((s) => s.stage === 'employer_testimony');
const RECENT = 6;

export function Overview() {
  const { user } = useAccount();
  const { data, error, loading, reload } = useLoad('/sessions');
  useScene('caller');
  return (
    <div className="page">
      <title>Overview | WitnessReady</title>
      <Rise as="h1">Hello, {user.name.split(' ')[0]}</Rise>
      {error && <LoadError error={error} retry={reload} />}
      {loading && <div className="widgets"><Skeleton height={380} radius={44} /><div><Skeleton height={182} radius={40} /><Skeleton height={182} radius={40} /></div></div>}
      {data && <Widgets sessions={data.sessions} />}
    </div>
  );
}

function Widgets({ sessions }) {
  const finished = sessions.filter((s) => s.completed).length;
  const heard = sessions.filter(heardEmployer);
  const recent = sessions.slice(0, RECENT).reverse(); // oldest first
  const longest = Math.max(1, ...recent.map((s) => s.durationMs));
  const last = sessions[0];
  const furthest = last ? Math.max(0, ...last.stages.map(({ stage }) => STAGES.findIndex((s) => s.id === stage))) : 0;
  return (
    <>
      <div className="widgets">
        <Glass as="section" className="launch">
          <h2>{last ? 'Ready for another round?' : 'Your first hearing is waiting'}</h2>
          <Voice count={STAGES.length} active={furthest} />
          <div className="launch-foot">
            <p className="big-figure"><strong>{finished}</strong> {finished === 1 ? 'hearing' : 'hearings'} finished</p>
            <Button to="/practice" size="large" arrow>Start a hearing</Button>
          </div>
        </Glass>
        <div>
          <Glass as="section" className="mini" delay={0.08}>
            <h2>Time practiced</h2>
            <div className="beads" aria-hidden="true">
              {recent.length ? recent.map((s, i) => <i key={s.id} className={i === recent.length - 1 ? 'is-on' : ''} style={{ '--size': `${10 + 34 * Math.sqrt(s.durationMs / longest)}px`, animationDelay: `${i * 70}ms` }} />) : <i style={{ '--size': '10px' }} />}
            </div>
            <strong>{clock(sessions.reduce((sum, s) => sum + s.durationMs, 0))}</strong>
          </Glass>
          <Glass as="section" className="mini" delay={0.16}>
            <h2>Let the witness finish</h2>
            <div className="beads is-even" aria-hidden="true">
              {heard.length ? heard.slice(0, RECENT).reverse().map((s, i) => <i key={s.id} className={s.interruptions ? 'is-open' : 'is-on'} style={{ '--size': '22px', animationDelay: `${i * 70}ms` }} />) : <i className="is-open" style={{ '--size': '22px' }} />}
            </div>
            <strong>{heard.length ? `${heard.filter((s) => !s.interruptions).length} of ${heard.length}` : 'Not yet'}</strong>
          </Glass>
        </div>
      </div>
      {last ? (
        <div className="two-up">
          <Glass as="section" className="panel" delay={0.1}><CapsuleChart sessions={sessions} /></Glass>
          <Glass as="section" className="panel" delay={0.16}>
            <header className="panel-head"><h2>Recent</h2><Link to="/dashboard/history">See all</Link></header>
            <ul className="rows">{sessions.slice(0, 4).map((s) => <PracticeRow key={s.id} session={s} />)}</ul>
          </Glass>
        </div>
      ) : (
        <Glass as="section" className="panel" delay={0.1}>
          <header className="panel-head"><h2>Cases to choose from</h2><Link to="/dashboard/case">Open the case files</Link></header>
          <ul className="points">{CASES.map(({ id, title, summary }) => <li key={id}><h3>{title}</h3><p>{summary}</p></li>)}<li><h3><Link to="/create">Your own case</Link></h3><p>Describe what happened, check every line, then practice it.</p></li></ul>
        </Glass>
      )}
    </>
  );
}
