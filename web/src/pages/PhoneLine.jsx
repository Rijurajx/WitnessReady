import { PhoneCall } from 'lucide-react';
import { Skeleton } from '../components/Loader.jsx';
import { Voice } from '../components/Voice.jsx';
import { Button, Glass, LoadError, Rise } from '../components/ui.jsx';
import { useLoad } from '../lib/api.js';
import { useScene } from '../lib/scene.js';

const pretty = (number) => number.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3');

const CALL = [
  ['The guide picks up', 'It tells you it is an AI and asks if you want to begin. Say yes.'],
  ['You choose a case', 'Say “lateness”, “hours” or “phone”. For one you wrote, say “my case” and enter its code. “Repeat” plays the facts again.'],
  ['The hearing starts', 'You answer the referee, take a question from the employer, then hear their side and respond.'],
  ['You get feedback', 'The guide tells you how you came across, and you can try once more.'],
  ['Leave whenever you like', 'Say “stop” or just hang up.'],
];

export function PhoneLine() {
  const { data, error, loading, reload } = useLoad('/info');
  useScene('caller', true);
  return (
    <div className="page">
      <title>Phone line | WitnessReady</title>
      <header className="page-top">
        <div>
          <Rise as="h1">Phone line</Rise>
          <p>The same hearing, over a regular phone call. No app and no internet needed.</p>
        </div>
      </header>
      {error && <LoadError error={error} retry={reload} />}
      {loading && <div className="pair"><Skeleton height={420} radius={44} /><Skeleton height={420} radius={44} /></div>}
      {data && (
        <div className="pair">
          {data.phoneNumber ? (
            <Glass as="section" className="panel dial">
              <Voice count={6} active={2} />
              <a href={`tel:${data.phoneNumber}`}>{pretty(data.phoneNumber)}</a>
              <p>Calls last up to 10 minutes. Phone practices don’t appear in your history. Your carrier’s usual rates apply.</p>
              <Button size="large" onClick={() => (window.location.href = `tel:${data.phoneNumber}`)}><PhoneCall size={18} aria-hidden="true" /> Call now</Button>
            </Glass>
          ) : (
            <Glass as="section" className="panel dial">
              <Voice count={6} active={2} />
              <strong className="dial-off">Not open yet</strong>
              <p>The number will show up here once the line is connected. Until then, the practice room runs the same hearing in your browser.</p>
              <Button to="/practice" arrow>Open the practice room</Button>
            </Glass>
          )}
          <Glass as="section" className="panel" delay={0.08}>
            <header className="panel-head"><h2>How a call goes</h2></header>
            <ol className="points is-numbered">{CALL.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ol>
          </Glass>
        </div>
      )}
    </div>
  );
}
