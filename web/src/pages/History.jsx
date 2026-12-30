import { Skeleton } from '../components/Loader.jsx';
import { PracticeRow } from '../components/PracticeRow.jsx';
import { Button, Glass, LoadError, Rise } from '../components/ui.jsx';
import { useLoad } from '../lib/api.js';
import { useScene } from '../lib/scene.js';

export function History() {
  const { data, error, loading, reload } = useLoad('/sessions');
  useScene('desk');
  return (
    <div className="page">
      <title>History | WitnessReady</title>
      <Rise as="h1">History</Rise>
      <p className="page-intro">Browser practices you did while signed in. We keep dates, times and counts, never your words.</p>
      {error && <LoadError error={error} retry={reload} />}
      {loading && <div className="glass panel stack">{[1, 2, 3, 4].map((i) => <Skeleton key={i} height={56} radius={16} />)}</div>}
      {data?.sessions.length === 0 && (
        <Glass className="panel is-centered">
          <h2>No practices yet</h2>
          <p>A practice appears here once you reach the referee’s first question.</p>
          <Button to="/practice" arrow>Start a hearing</Button>
        </Glass>
      )}
      {data?.sessions.length > 0 && <Glass className="panel"><ul className="rows">{data.sessions.map((s) => <PracticeRow key={s.id} session={s} />)}</ul></Glass>}
    </div>
  );
}
