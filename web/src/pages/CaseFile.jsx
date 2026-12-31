import { FileCheck2, Lock } from 'lucide-react';
import { useState } from 'react';
import { CasePicker, Facts, OwnInvite } from '../components/CasePicker.jsx';
import { OwnTools } from '../components/OwnTools.jsx';
import { Button, Glass, Rise, Speaker } from '../components/ui.jsx';
import { practiceLink, useCase } from '../lib/case.js';
import { castFor } from '../lib/people.js';
import { useScene } from '../lib/scene.js';

export function CaseFile() {
  const { id, own, caseFile, choose } = useCase();
  const [opened, setOpened] = useState(null); // the case whose testimony is showing
  const witness = caseFile && castFor(caseFile).employer;
  const open = Boolean(caseFile) && (caseFile.own || opened === id);
  useScene(open ? witness.scene : 'desk', open);
  return (
    <div className="page">
      <title>Case file | WitnessReady</title>
      <header className="page-top">
        <div>
          <Rise as="h1">Case files</Rise>
          <p>Three made-up cases, or one you write yourself. You and the employer remember it differently.</p>
        </div>
        {caseFile && <Button to={practiceLink(id)} arrow>Start a hearing</Button>}
      </header>
      <CasePicker chosen={id} onChoose={choose} />
      {!caseFile && <OwnInvite own={own} />}
      {caseFile && <div className="pair is-even">
        <Glass as="section" className="panel">
          <header className="panel-head"><h2>{caseFile.own ? 'What you know' : `You are ${caseFile.player.name}`}</h2></header>
          <p className="case-intro">{caseFile.setting} {caseFile.practices && `Good for practicing: ${caseFile.practices[0].toLowerCase()}${caseFile.practices.slice(1)}`}</p>
          <Facts caseFile={caseFile} />
          {caseFile.own && <OwnTools own={own} />}
        </Glass>
        <Glass as="section" className="panel hers" delay={0.08}>
          <header className="panel-head"><h2>What {witness.name} will say</h2></header>
          {open ? (
            <ul className="lines">
              {caseFile.employer.testimony.map((line) => (
                <li key={line.id}>
                  <Speaker who={witness} />
                  <blockquote>{line.text}</blockquote>
                  <span className="source"><FileCheck2 size={16} strokeWidth={1.5} aria-hidden="true" /> {caseFile.own ? 'Approved by you' : 'From the fictional case file'}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="sealed">
              <span className="seal"><Lock size={30} strokeWidth={1.25} aria-hidden="true" /></span>
              <p>In the practice, you hear this for the first time on the call. Try it once before you look.</p>
              <Button look="soft" onClick={() => setOpened(id)}>Show the testimony</Button>
            </div>
          )}
        </Glass>
      </div>}
    </div>
  );
}
