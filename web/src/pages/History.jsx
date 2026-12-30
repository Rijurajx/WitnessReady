import { Skeleton } from '../components/Loader.jsx';
import { PracticeRow } from '../components/PracticeRow.jsx';
import { Button, LoadError } from '../components/ui.jsx';
import { useLoad } from '../lib/api.js';

export function History() {
  const { data, error, loading, reload } = useLoad('/sessions');
  return (
    <div className="page">
      <title>History | WitnessReady</title>
      <h1>History</h1>
      <p className="page-intro">Browser practices you did while signed in. We keep dates, times and counts, never your words.</p>
      {error && <LoadError error={error} retry={reload} />}
      {loading && <div className="card stack">{[1, 2, 3, 4].map((i) => <Skeleton key={i} height={56} radius={16} />)}</div>}
      {data?.sessions.length === 0 && (
        <div className="card empty">
          <h2>No practices yet</h2>
          <p>A practice appears here once you reach the referee’s first question.</p>
          <Button to="/practice" arrow>Start a hearing</Button>
        </div>
      )}
      {data?.sessions.length > 0 && <div className="card"><ul className="rows">{data.sessions.map((s) => <PracticeRow key={s.id} session={s} />)}</ul></div>}
    </div>
  );
}
