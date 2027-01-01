import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { PageLoader } from '../components/Loader.jsx';
import { Voice } from '../components/Voice.jsx';
import { Button, Glass, Logo } from '../components/ui.jsx';
import { api, useLoad } from '../lib/api.js';
import { practices } from '../lib/invite.js';
import { useScene } from '../lib/scene.js';

export function Invite() {
  useScene('caller');
  const { code } = useParams();
  const { data, error, loading, reload } = useLoad(`/invite?code=${encodeURIComponent(code)}`);
  if (loading) return <PageLoader />;
  return (
    <div className="room">
      <title>Your invite | WitnessReady</title>
      <header className="room-bar wrap"><Logo /></header>
      <main className="center-stage">
        <Glass className="panel is-centered">
          <Voice count={5} active={0} />
          {error ? <Problem title="We can’t open your invite" text={error.message}><Button size="large" onClick={reload}>Try again</Button></Problem>
            : data.invite?.left === 0 ? <UsedUp total={data.invite.total} />
            : data.invite || data.open ? <Welcome code={code} {...data} />
            : <Problem title="This invite link isn’t open" text="Check the link, or ask the person who sent it."><Button to="/" size="large">Go to the home page</Button></Problem>}
        </Glass>
      </main>
    </div>
  );
}

function Welcome({ code, invite, total }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const accept = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (!invite) await api('POST', '/invite', { code });
      navigate('/practice');
    } catch (error) {
      setProblem(error.message);
      setBusy(false);
    }
  };
  return (
    <>
      <h1>{invite ? 'Welcome back' : 'You’re invited to try a hearing'}</h1>
      <p>Practice an Illinois unemployment appeal hearing out loud, with an AI referee and employer. The cases are made up.</p>
      <p>{invite ? `You have ${practices(invite.left)} left.` : `You have ${practices(total)}, and you don’t need an account.`}</p>
      <Button size="large" arrow busy={busy} onClick={accept}>Choose a case</Button>
      {problem && <p role="alert">{problem}</p>}
      <p className="fine">This is practice, not legal advice.{!invite && ' A cookie counts your practices.'}</p>
    </>
  );
}

const Problem = ({ title, text, children }) => <><h1>{title}</h1><p>{text}</p>{children}</>;

export const UsedUp = ({ total }) => (
  <Problem title="Thank you for trying WitnessReady" text={`You have used all ${practices(total)} in your invite.`}>
    <Button to="/" size="large">Go to the home page</Button>
  </Problem>
);
