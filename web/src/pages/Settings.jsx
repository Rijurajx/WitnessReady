import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Dialog } from '../components/Dialog.jsx';
import { useToast } from '../components/Toast.jsx';
import { Button, Field, FormError, Glass, Rise } from '../components/ui.jsx';
import { useAccount } from '../lib/account.jsx';
import { api, useSubmit } from '../lib/api.js';
import { useScene } from '../lib/scene.js';

export function Settings() {
  const { user, setUser } = useAccount();
  const [asking, setAsking] = useState(false);
  const [moving, setMoving] = useState(false);
  useScene('desk');
  const navigate = useNavigate();
  const toast = useToast();
  const rename = useSubmit(async (values) => {
    setUser((await api('PATCH', '/me', values)).user);
    toast('Profile saved');
  });
  const change = useSubmit(async (values, form) => {
    if (values.password !== values.confirm) {
      throw Object.assign(new Error('The two passwords don’t match.'), { fields: { confirm: 'The two passwords don’t match.' } });
    }
    await api('POST', '/me/password', values);
    form.reset();
    toast('Password changed. Other devices are signed out.');
  });
  const remove = useSubmit(async (values) => {
    await api('DELETE', '/me', values);
    toast('Your account is deleted');
    navigate('/');
    setUser(null);
  });
  return (
    <div className="page">
      <title>Settings | WitnessReady</title>
      <header className="page-top"><Rise as="h1">Settings</Rise></header>
      <div className="pair is-even">
        <Glass as="form" className="panel stack" onSubmit={rename.submit} noValidate>
          <h2>Profile</h2>
          <Field label="Full name" name="name" defaultValue={user.name} autoComplete="name" error={rename.fields.name} />
          <Field label="Username" name="username" defaultValue={user.username ?? ''} autoComplete="username" autoCapitalize="none" spellCheck="false" maxLength={20} hint={user.username ? undefined : 'Pick one to sign in without your email'} error={rename.fields.username} />
          {!user.google && (
            <div className="fact-line">
              <div><span>Email</span><strong>{user.email}</strong></div>
              <Button look="soft" onClick={() => setMoving(true)}>Change</Button>
            </div>
          )}
          <FormError>{rename.error}</FormError>
          <Button type="submit" busy={rename.busy}>Save profile</Button>
        </Glass>
        {user.google && <GoogleCard email={user.email} />}
        {user.hasPassword && <Glass as="form" className="panel stack" onSubmit={change.submit} noValidate>
          <h2>Password</h2>
          <input type="hidden" autoComplete="username" value={user.email} readOnly />
          <Field label="Current password" name="current" type="password" autoComplete="current-password" error={change.fields.current} />
          <Field label="New password" name="password" type="password" autoComplete="new-password" hint="At least 10 characters" error={change.fields.password} />
          <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" error={change.fields.confirm} />
          <FormError>{change.error}</FormError>
          <Button type="submit" busy={change.busy}>Change password</Button>
        </Glass>}
      </div>
      <Glass as="section" className="panel farewell" delay={0.12}>
        <div><h2>Delete account</h2><p>Removes your account and all practice history right away.</p></div>
        <Button look="danger" onClick={() => setAsking(true)}>Delete account</Button>
      </Glass>
      <Dialog title="Change your email" open={moving} onClose={() => setMoving(false)}>
        <ChangeEmail onClose={() => setMoving(false)} />
      </Dialog>
      <Dialog title="Delete your account?" open={asking} onClose={() => setAsking(false)}>
        <form className="stack" onSubmit={remove.submit} noValidate>
          <p>Your account and practice history will be gone for good. {user.hasPassword ? 'Enter your password to confirm.' : `Type ${user.email} to confirm.`}</p>
          {user.hasPassword ? <Field label="Password" name="password" type="password" autoComplete="current-password" error={remove.fields.password} /> : <Field label="Email" name="email" type="email" autoComplete="off" error={remove.fields.email} />}
          <FormError>{remove.error}</FormError>
          <div className="actions"><Button type="submit" look="danger" busy={remove.busy}>Delete everything</Button><Button look="soft" onClick={() => setAsking(false)}>Cancel</Button></div>
        </form>
      </Dialog>
    </div>
  );
}

/** Google looks after the email and password of these accounts, so there is nothing to edit here. */
function GoogleCard({ email }) {
  return (
    <Glass as="section" className="panel stack google-card">
      <h2>Sign-in</h2>
      <p>You sign in with Google, so Google looks after your email and password.</p>
      <div className="fact-line"><div><span>Google account</span><strong>{email}</strong></div></div>
      <a className="button soft" href="https://myaccount.google.com/security" target="_blank" rel="noreferrer">
        <span className="button-label">Open Google security<ExternalLink size={16} aria-hidden="true" /></span>
      </a>
    </Glass>
  );
}

function ChangeEmail({ onClose }) {
  const { setUser } = useAccount();
  const toast = useToast();
  const [pending, setPending] = useState(null); // { token, email } while we wait for the emailed code
  const finish = ({ user }) => {
    setUser(user);
    toast('Email changed');
    onClose();
  };
  const ask = useSubmit(async (values) => {
    const answer = await api('POST', '/me/email', values);
    if (answer.verify) setPending(answer.verify);
    else finish(answer);
  });
  const verify = useSubmit(async ({ code }) => finish(await api('POST', '/me/email/verify', { token: pending.token, code: code.replace(/\s/g, '') })));
  if (pending) {
    return (
      <form key="code" className="stack code-form" onSubmit={verify.submit} noValidate>
        <p>We sent a 6-digit code to {pending.email}. Look in your spam folder too.</p>
        <Field label="Code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} error={verify.fields.code} autoFocus />
        <FormError>{verify.error}</FormError>
        <div className="actions"><Button type="submit" busy={verify.busy}>Change email</Button><Button look="soft" onClick={() => setPending(null)}>Start again</Button></div>
      </form>
    );
  }
  return (
    <form key="ask" className="stack" onSubmit={ask.submit} noValidate>
      <p>We’ll send a code to the new address to check that it’s yours.</p>
      <Field label="New email" name="email" type="email" autoComplete="email" error={ask.fields.email} autoFocus />
      <Field label="Password" name="password" type="password" autoComplete="current-password" error={ask.fields.password} />
      <FormError>{ask.error}</FormError>
      <div className="actions"><Button type="submit" busy={ask.busy}>Send code</Button><Button look="soft" onClick={onClose}>Cancel</Button></div>
    </form>
  );
}
