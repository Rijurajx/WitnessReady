import { CASES } from '../../../src/cases/index.js';
import { Dots } from './Loader.jsx';
import { Button, Glass } from './ui.jsx';

const OWN = { id: 'own', title: 'Your own case', summary: 'Describe what happened, check every line, then practice it.' };

/** The made-up cases and the visitor's own, side by side. One is always chosen. */
export const CasePicker = ({ chosen, onChoose }) => (
  <div className="picks" role="group" aria-label="Choose a case">
    {[...CASES, OWN].map(({ id, title, summary }) => (
      <button key={id} type="button" className="glass pick" aria-pressed={id === chosen} onClick={() => onChoose(id)}>
        <strong>{title}</strong>
        <span>{summary}</span>
      </button>
    ))}
  </div>
);

export const Facts = ({ caseFile }) => (
  <ol className="facts">
    {caseFile.facts.map(({ date, text }, i) => <li key={i} className={date ? '' : 'is-undated'}>{date && <time>{date}</time>}<p>{text}</p></li>)}
  </ol>
);

const STEPS = [
  ['Describe it', 'Say or type why the job ended, and what the employer says about it.'],
  ['Check every line', 'You get a draft. Change it, add to it, or remove lines. The employer only says what you approve.'],
  ['Practice it', 'Use the practice room, or take your code to the phone line once it opens.'],
];

/** Shown where a case would be, when the visitor has not written one. */
export function OwnInvite({ own, heading: Heading = 'h1' }) {
  if (own.status === 'waiting' || own.status === 'loading') return <Glass className="panel own-invite"><Dots label="Loading your case" /></Glass>;
  if (own.status === 'failed') {
    return (
      <Glass className="panel own-invite" role="alert">
        <div><h2>We can’t open your case right now</h2><p>The made-up cases still work.</p></div>
        <div className="actions"><Button look="soft" onClick={own.retry}>Try again</Button></div>
      </Glass>
    );
  }
  return (
    <Glass className="panel own-invite">
      <div>
        <Heading>Practice your own case</Heading>
        <p>No account needed. It deletes itself after two days, or whenever you choose.</p>
        <div className="actions"><Button to="/create" size="large" arrow>Create your case</Button></div>
      </div>
      <ol className="points is-numbered">{STEPS.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ol>
    </Glass>
  );
}
