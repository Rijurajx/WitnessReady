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
  useScene('desk');
  const navigate = useNavigate();
  const toast = useToast();
  const rename = useSubmit(async (values) => {
    setUser((await api('PATCH', '/me', values)).user);
    toast('Name saved');
  });
  const change = useSubmit(async (values, form) => {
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
          <Field label="First name" name="name" defaultValue={user.name} autoComplete="given-name" error={rename.fields.name} />
          <Field label="Email" name="email-shown" value={user.email} readOnly />
          <FormError>{rename.error}</FormError>
          <Button type="submit" busy={rename.busy}>Save name</Button>
        </Glass>
        <Glass as="form" className="panel stack" onSubmit={change.submit} noValidate>
          <h2>Password</h2>
          <input type="hidden" autoComplete="username" value={user.email} readOnly />
          <Field label="Current password" name="current" type="password" autoComplete="current-password" error={change.fields.current} />
          <Field label="New password" name="password" type="password" autoComplete="new-password" hint="At least 10 characters" error={change.fields.password} />
          <FormError>{change.error}</FormError>
          <Button type="submit" busy={change.busy}>Change password</Button>
        </Glass>
      </div>
      <Glass as="section" className="panel farewell" delay={0.12}>
        <div><h2>Delete account</h2><p>Removes your account and all practice history right away.</p></div>
        <Button look="danger" onClick={() => setAsking(true)}>Delete account</Button>
      </Glass>
      <Dialog title="Delete your account?" open={asking} onClose={() => setAsking(false)}>
        <form className="stack" onSubmit={remove.submit} noValidate>
          <p>Your account and practice history will be gone for good. Enter your password to confirm.</p>
          <Field label="Password" name="password" type="password" autoComplete="current-password" error={remove.fields.password} />
          <FormError>{remove.error}</FormError>
          <div className="actions"><Button type="submit" look="danger" busy={remove.busy}>Delete everything</Button><Button look="soft" onClick={() => setAsking(false)}>Cancel</Button></div>
        </form>
      </Dialog>
    </div>
  );
}
