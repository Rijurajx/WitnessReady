import { FileCheck2, Lock } from 'lucide-react';
import { useState } from 'react';
import { latenessCase } from '../../../src/case.js';
import { Button, Glass, Rise, Speaker } from '../components/ui.jsx';
import { PEOPLE } from '../lib/people.js';
import { useScene } from '../lib/scene.js';

export function CaseFile() {
  const [open, setOpen] = useState(false);
  useScene(open ? 'employer' : 'desk', open);
  return (
    <div className="page">
      <title>Case file | WitnessReady</title>
      <Rise as="h1">Jordan Ellis and Lakeside Grocery</Rise>
      <p className="page-intro">You play Jordan, who stocked shelves at a made-up store. This is what you know when the hearing starts.</p>
      <Glass as="section" className="panel"><Facts /></Glass>
      <Glass as="section" className="panel" delay={0.08}>
        <header className="panel-head"><h2>What Ms. Carter will say</h2></header>
        {open ? (
          <ul className="lines">
            {latenessCase.employer.testimony.map((line) => (
              <li key={line.id}>
                <Speaker who={PEOPLE.employer} />
                <blockquote>{line.text}</blockquote>
                <span className="source"><FileCheck2 size={16} strokeWidth={1.5} aria-hidden="true" /> From the fictional case file</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="sealed">
            <Lock size={22} strokeWidth={1.5} aria-hidden="true" />
            <p>In the practice, you hear this for the first time on the call. Try it once before you look.</p>
            <Button look="soft" onClick={() => setOpen(true)}>Show her testimony</Button>
          </div>
        )}
      </Glass>
      <div className="actions"><Button to="/practice" arrow>Start a hearing</Button></div>
    </div>
  );
}

export const Facts = () => (
  <ol className="facts">
    {latenessCase.facts.map(({ date, text }) => <li key={date}><time>{date}</time><p>{text}</p></li>)}
  </ol>
);
