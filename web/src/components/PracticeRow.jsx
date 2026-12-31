import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { caseById } from '../../../src/cases/index.js';
import { clock, dayAndTime } from '../lib/format.js';
import { stageName } from '../lib/people.js';

export const reached = (session) => (session.completed ? 'Finished the hearing' : `Left at: ${stageName(session.stages.at(-1)?.stage)}`);

export const PracticeRow = ({ session }) => (
  <li>
    <Link to={`/dashboard/history/${session.id}`} className="row">
      <span className={`row-mark ${session.completed ? 'is-done' : ''}`} aria-hidden="true" />
      <span className="row-main"><strong>{dayAndTime(session.startedAt)}</strong><small>{caseById(session.caseId)?.title}. {reached(session)}</small></span>
      <span className="row-time">{clock(session.durationMs)}</span>
      <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
    </Link>
  </li>
);
