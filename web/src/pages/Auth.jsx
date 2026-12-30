import { Check, Copy } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { PageLoader } from '../components/Loader.jsx';
import { Orb } from '../components/Orb.jsx';
import { Button, Field, FormError, Logo, Speaker } from '../components/ui.jsx';
import { useAccount } from '../lib/account.jsx';
import { api, useSubmit } from '../lib/api.js';
import { PEOPLE } from '../lib/people.js';

const LINES = {
  signIn: { who: 'referee', text: 'Thank you for coming back. Shall we begin?' },
  signUp: { who: 'guide', text: 'Take your time. You can say repeat or stop whenever you like.' },
  reset: { who: 'guide', text: "Let’s get you back in." },
};

function AuthFrame({ title, intro, scene, children }) {
  const { who, text } = LINES[scene];
  return (
    <div className="auth">
      <title>{`${title} | WitnessReady`}</title>
      <main className="auth-side">
        <Logo />
        <motion.div className="auth-form" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <h1>{title}</h1>
          {intro && <p className="muted">{intro}</p>}
          {children}
        </motion.div>
      </main>
      <aside className={`auth-scene ${PEOPLE[who].className}`} aria-hidden="true">
        <Orb speaker={who} mode="speaking" />
        <div className="auth-line"><Speaker who={PEOPLE[who]} /><p>{text}</p></div>
      </aside>
    </div>
  );
}

const useDestination = () => {
  const from = useLocation().state?.from;
  return typeof from === 'string' && from.startsWith('/dashboard') ? from : '/dashboard';
};

export function SignIn() {
  const { user, loading, setUser } = useAccount();
  const location = useLocation();
  const destination = useDestination();
  const { busy, error, fields, submit } = useSubmit(async (values) => {
    const { user } = await api('POST', '/auth/sign-in', values);
    setUser(user);
  });
  if (loading) return <PageLoader />;
  if (user) return <Navigate to={destination} replace />;
  return (
    <AuthFrame title="Welcome back" scene="signIn">
      <form onSubmit={submit} noValidate>
        <Field label="Email" name="email" type="email" autoComplete="email" error={fields.email} autoFocus />
        <Field label="Password" name="password" type="password" autoComplete="current-password" error={fields.password} />
        <FormError>{error}</FormError>
        <Button type="submit" size="large wide" busy={busy}>Sign in</Button>
      </form>
      <p className="auth-links"><Link to="/reset">Forgot your password?</Link><span>New here? <Link to="/sign-up" state={location.state}>Create an account</Link></span></p>
    </AuthFrame>
  );
}

export function SignUp() {
  const { user, loading, setUser } = useAccount();
  const location = useLocation();
  const destination = useDestination();
  const [code, setCode] = useState('');
  const { busy, error, fields, submit } = useSubmit(async (values) => {
    const { user, recoveryCode } = await api('POST', '/auth/sign-up', values);
    setCode(recoveryCode);
    setUser(user);
  });
  if (loading) return <PageLoader />;
  if (code) return <RecoveryCode code={code} destination={destination} scene="signUp" />;
  if (user) return <Navigate to={destination} replace />;
  return (
    <AuthFrame title="Create your account" intro="Keep track of when you practiced. Your words are never saved." scene="signUp">
      <form onSubmit={submit} noValidate>
        <Field label="First name" name="name" autoComplete="given-name" error={fields.name} autoFocus />
        <Field label="Email" name="email" type="email" autoComplete="email" error={fields.email} />
        <Field label="Password" name="password" type="password" autoComplete="new-password" hint="At least 10 characters" error={fields.password} />
        <FormError>{error}</FormError>
        <Button type="submit" size="large wide" busy={busy}>Create account</Button>
      </form>
      <p className="auth-links"><Link to="/practice">Practice as a guest</Link><span>Have an account? <Link to="/sign-in" state={location.state}>Sign in</Link></span></p>
    </AuthFrame>
  );
}

export function Reset() {
  const { setUser } = useAccount();
  const [code, setCode] = useState('');
  const { busy, error, fields, submit } = useSubmit(async (values) => {
    const { user, recoveryCode } = await api('POST', '/auth/reset', values);
    setCode(recoveryCode);
    setUser(user);
  });
  if (code) return <RecoveryCode code={code} destination="/dashboard" scene="reset" />;
  return (
    <AuthFrame title="Reset your password" intro="Use the recovery code you saved when you created your account." scene="reset">
      <form onSubmit={submit} noValidate>
        <Field label="Email" name="email" type="email" autoComplete="email" error={fields.email} autoFocus />
        <Field label="Recovery code" name="recoveryCode" autoComplete="off" spellCheck="false" error={fields.recoveryCode} />
        <Field label="New password" name="password" type="password" autoComplete="new-password" hint="At least 10 characters" error={fields.password} />
        <FormError>{error}</FormError>
        <Button type="submit" size="large wide" busy={busy}>Set new password</Button>
      </form>
      <p className="auth-links"><Link to="/sign-in">Back to sign in</Link></p>
    </AuthFrame>
  );
}

function RecoveryCode({ code, destination, scene }) {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const copy = () => navigator.clipboard?.writeText(code).then(() => setCopied(true), () => {});
  return (
    <AuthFrame title="Save your recovery code" intro="We don’t send email, so this code is the only way back in if you forget your password. We can’t show it again." scene={scene}>
      <div className="recovery">
        <code>{code}</code>
        <Button look="glass" onClick={copy}>{copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copied ? 'Copied' : 'Copy code'}</Button>
      </div>
      <Button size="large wide" onClick={() => navigate(destination, { replace: true })}>I saved it</Button>
    </AuthFrame>
  );
}
