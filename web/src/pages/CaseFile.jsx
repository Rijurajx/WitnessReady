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
      <header className="page-top">
        <div>
          <Rise as="h1">Jordan Ellis and Lakeside Grocery</Rise>
          <p>You play Jordan, who stocked shelves at a made-up store. You and Ms. Carter remember it differently.</p>
        </div>
        <Button to="/practice" arrow>Start a hearing</Button>
      </header>
      <div className="pair is-even">
        <Glass as="section" className="panel">
          <header className="panel-head"><h2>What you know</h2></header>
          <Facts />
        </Glass>
        <Glass as="section" className="panel hers" delay={0.08}>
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
              <span className="seal"><Lock size={30} strokeWidth={1.25} aria-hidden="true" /></span>
              <p>In the practice, you hear this for the first time on the call. Try it once before you look.</p>
              <Button look="soft" onClick={() => setOpen(true)}>Show her testimony</Button>
            </div>
          )}
        </Glass>
      </div>
    </div>
  );
}

export const Facts = () => (
  <ol className="facts">
    {latenessCase.facts.map(({ date, text }) => <li key={date}><time>{date}</time><p>{text}</p></li>)}
  </ol>
);
