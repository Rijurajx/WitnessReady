import { Link } from 'react-router';
import { Skeleton } from '../components/Loader.jsx';
import { MinutesChart } from '../components/MinutesChart.jsx';
import { Orb } from '../components/Orb.jsx';
import { PracticeRow } from '../components/PracticeRow.jsx';
import { Button, LoadError } from '../components/ui.jsx';
import { useAccount } from '../lib/account.jsx';
import { useLoad } from '../lib/api.js';
import { clock } from '../lib/format.js';
import { Facts } from './CaseFile.jsx';

const heardEmployer = (session) => session.stages.some((s) => s.stage === 'employer_testimony');

export function Overview() {
  const { user } = useAccount();
  const { data, error, loading, reload } = useLoad('/sessions');
  const sessions = data?.sessions ?? [];
  const heard = sessions.filter(heardEmployer);
  const stats = [
    ['Hearings finished', sessions.filter((s) => s.completed).length],
    ['Time practiced', clock(sessions.reduce((sum, s) => sum + s.durationMs, 0))],
    ['Let the witness finish', heard.length ? `${heard.filter((s) => !s.interruptions).length}/${heard.length}` : '0'],
  ];
  return (
    <div className="page">
      <title>Overview | WitnessReady</title>
      <h1>Hello, {user.name}</h1>
      <section className="launch">
        <div>
          <h2>{sessions.length ? 'Ready for another round?' : 'Your first hearing is waiting'}</h2>
          <p>Jordan Ellis against Lakeside Grocery. The referee and Ms. Carter are standing by.</p>
          <Button to="/practice" look="glow" size="large" arrow>Start a hearing</Button>
        </div>
        <Orb speaker="referee" mode="idle" />
      </section>
      {error && <LoadError error={error} retry={reload} />}
      {loading && (
        <>
          <div className="stats">{[1, 2, 3].map((i) => <Skeleton key={i} height={128} radius={24} />)}</div>
          <Skeleton height={300} radius={24} />
        </>
      )}
      {data && (
        <>
          <dl className="stats">
            {stats.map(([label, value]) => <div className="stat" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          {sessions.length === 0 && (
            <section className="card">
              <header className="card-head"><h2>Learn Jordan’s story first</h2><Link to="/dashboard/case">Open the case file</Link></header>
              <Facts />
            </section>
          )}
          {sessions.length > 0 && (
            <div className="two-up">
              <section className="card"><MinutesChart sessions={sessions} /></section>
              <section className="card">
                <header className="card-head"><h2>Recent</h2><Link to="/dashboard/history">See all</Link></header>
                <ul className="rows">{sessions.slice(0, 4).map((s) => <PracticeRow key={s.id} session={s} />)}</ul>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
