import { ArrowLeft, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { caseById, latenessCase } from '../../../src/cases/index.js';
import { Dialog } from '../components/Dialog.jsx';
import { Skeleton } from '../components/Loader.jsx';
import { reached } from '../components/PracticeRow.jsx';
import { useToast } from '../components/Toast.jsx';
import { Button, Glass, LoadError, Rise } from '../components/ui.jsx';
import { api, useLoad } from '../lib/api.js';
import { practiceLink } from '../lib/case.js';
import { clock, count, dayAndTime } from '../lib/format.js';
import { STAGES, castFor, stageName } from '../lib/people.js';
import { useScene } from '../lib/scene.js';

export function HistoryDetail() {
  const { id } = useParams();
  const { data, error, loading, reload } = useLoad(`/sessions/${encodeURIComponent(id)}`);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  useScene('referee');
  const navigate = useNavigate();
  const toast = useToast();
  const session = data?.session;
  const caseFile = caseById(session?.caseId) ?? latenessCase;
  const people = castFor(caseFile);
  const remove = async () => {
    setBusy(true);
    try {
      await api('DELETE', `/sessions/${id}`);
      toast('Practice deleted');
      navigate('/dashboard/history', { replace: true });
    } catch (problem) {
      toast(problem.message);
      setBusy(false);
    }
  };
  const longest = Math.max(1, ...(session?.stages.map((s) => s.ms) ?? []));
  return (
    <div className="page">
      <title>Practice | WitnessReady</title>
      <Link className="back" to="/dashboard/history"><ArrowLeft size={18} aria-hidden="true" /> History</Link>
      {error && <LoadError error={error} retry={reload} />}
      {loading && <><Skeleton height={48} width="60%" /><Skeleton height={128} radius={40} /><Skeleton height={380} radius={40} /></>}
      {session && (
        <>
          <Rise as="h1">{caseFile.title}</Rise>
          <p>{dayAndTime(session.startedAt)}</p>
          <Glass as="dl" className="panel figures">
            <div><dt>Length</dt><dd>{clock(session.durationMs)}</dd></div>
            <div><dt>Spoke over the witness</dt><dd>{session.interruptions}</dd></div>
            <div><dt>Second try</dt><dd>{session.retried ? 'Yes' : 'No'}</dd></div>
          </Glass>
          <Glass as="section" className="panel" delay={0.08}>
            <header className="panel-head"><h2>Where the time went</h2><span>{reached(session)}</span></header>
            <ol className="timeline">
              {session.stages.map(({ stage, ms }, i) => {
                const who = people[STAGES.find((s) => s.id === stage)?.who ?? 'guide'];
                return (
                  <li key={i} className={who.className}>
                    <span>{stageName(stage)}<small>{who.name}</small></span>
                    <span className="timeline-track"><i style={{ width: `${Math.max(1, (ms / longest) * 100)}%`, animationDelay: `${i * 50}ms` }} /></span>
                    <span className="row-time">{clock(ms)}</span>
                  </li>
                );
              })}
            </ol>
          </Glass>
          <div className="actions">
            <Button to={practiceLink(caseFile)} arrow>Practice again</Button>
            <Button look="soft" onClick={() => setAsking(true)}><Trash2 size={16} aria-hidden="true" /> Delete</Button>
          </div>
          <Dialog title="Delete this practice?" open={asking} onClose={() => setAsking(false)}>
            <p>This removes the {clock(session.durationMs)} practice from {dayAndTime(session.startedAt)}, with its {count(session.stages.length, 'part')}. It can’t be undone.</p>
            <div className="actions"><Button look="danger" busy={busy} onClick={remove}>Delete practice</Button><Button look="soft" onClick={() => setAsking(false)}>Keep it</Button></div>
          </Dialog>
        </>
      )}
    </div>
  );
}
