import { CASES } from '../../../src/cases/index.js';

/** The made-up cases, side by side. One is always chosen. */
export const CasePicker = ({ chosen, onChoose }) => (
  <div className="picks" role="group" aria-label="Choose a case">
    {CASES.map(({ id, title, summary }) => (
      <button key={id} type="button" className="glass pick" aria-pressed={id === chosen.id} onClick={() => onChoose(id)}>
        <strong>{title}</strong>
        <span>{summary}</span>
      </button>
    ))}
  </div>
);

export const Facts = ({ caseFile }) => (
  <ol className="facts">
    {caseFile.facts.map(({ date, text }) => <li key={date}><time>{date}</time><p>{text}</p></li>)}
  </ol>
);
