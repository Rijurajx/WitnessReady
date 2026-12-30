import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { GoogleButton } from '../components/GoogleButton.jsx';
import { PageLoader } from '../components/Loader.jsx';
import { useToast } from '../components/Toast.jsx';
import { Button, Field, FormError, Glass, Logo, Rise, Speaker } from '../components/ui.jsx';
import { useAccount } from '../lib/account.jsx';
import { api, useLoad, useSubmit } from '../lib/api.js';
import { PEOPLE } from '../lib/people.js';
import { useScene } from '../lib/scene.js';

const LINES = {
  signIn: { who: 'referee', text: 'Thank you for coming back. Shall we begin?' },
  signUp: { who: 'you', text: 'I’d like to practice first.' },
  verify: { who: 'referee', text: 'One moment while we confirm who is on the line.' },
  reset: { who: 'guide', text: 'Let’s get you back in.' },
};

function AuthFrame({ title, intro, scene, wide = false, children }) {
  const { who, text } = LINES[scene];
  useScene(PEOPLE[who].scene, true);
  return (
    <div className="auth wrap">
      <title>{`${title} | WitnessReady`}</title>
      <header><Logo /></header>
      <main>
        <Glass className={`panel auth-card ${wide ? 'is-wide' : ''}`}>
          <h1>{title}</h1>
          {intro && <p>{intro}</p>}
          {children}
        </Glass>
      </main>
      <Rise className="auth-line" delay={0.4} aria-hidden="true"><Speaker who={PEOPLE[who]} /><p>{text}</p></Rise>
    </div>
  );
}

const useDestination = () => {
  const from = useLocation().state?.from;
  return typeof from === 'string' && from.startsWith('/dashboard') ? from : '/dashboard';
};

const PROBLEMS = {
  google: 'Google sign-in didn’t finish. Please try again.',
  password: 'That email already has an account here. Sign in with your password instead.',
  busy: 'Too many attempts. Wait 15 minutes and try again.',
};

export function SignIn() {
  const { user, loading, setUser } = useAccount();
  const location = useLocation();
  const destination = useDestination();
  const problem = PROBLEMS[useSearchParams()[0].get('problem')];
  const { busy, error, fields, submit } = useSubmit(async (values) => {
    const { user } = await api('POST', '/auth/sign-in', values);
    setUser(user);
  });
  if (loading) return <PageLoader />;
  if (user) return <Navigate to={destination} replace />;
  return (
    <AuthFrame title="Welcome back" scene="signIn">
      {problem && !error && <FormError>{problem}</FormError>}
      <GoogleButton next={destination} />
      <form onSubmit={submit} noValidate>
        <Field label="Username or email" name="login" autoComplete="username" autoCapitalize="none" spellCheck="false" error={fields.login} autoFocus />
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
  const [pending, setPending] = useState(null); // { token, email } while we wait for the emailed code
  const [code, setCode] = useState('');
  const finish = ({ user, recoveryCode }) => {
    setCode(recoveryCode);
    setUser(user);
  };
  const { busy, error, fields, submit } = useSubmit(async (values) => {
    if (values.password !== values.confirm) throw mismatch();
    const answer = await api('POST', '/auth/sign-up', values);
    if (answer.verify) setPending(answer.verify);
    else finish(answer);
  });
  if (loading) return <PageLoader />;
  if (code) return <RecoveryCode code={code} destination={destination} scene="signUp" />;
  if (user) return <Navigate to={destination} replace />;
  if (pending) return <CheckEmail {...pending} onDone={finish} onBack={() => setPending(null)} />;
  return (
    <AuthFrame title="Create your account" intro="Keep track of when you practiced. Your words are never saved." scene="signUp" wide>
      <GoogleButton next={destination} />
      <form onSubmit={submit} noValidate>
        <div className="field-pair">
          <Field label="Full name" name="name" autoComplete="name" error={fields.name} autoFocus />
          <Field label="Username" name="username" autoComplete="username" autoCapitalize="none" spellCheck="false" maxLength={20} error={fields.username} />
        </div>
        <Field label="Email" name="email" type="email" autoComplete="email" error={fields.email} />
        <div className="field-pair">
          <Field label="Password" name="password" type="password" autoComplete="new-password" hint="At least 10 characters" error={fields.password} />
          <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" error={fields.confirm} />
        </div>
        <FormError>{error}</FormError>
        <Button type="submit" size="large wide" busy={busy}>Create account</Button>
      </form>
      <p className="auth-links"><Link to="/practice">Practice as a guest</Link><span>Have an account? <Link to="/sign-in" state={location.state}>Sign in</Link></span></p>
    </AuthFrame>
  );
}

const mismatch = () => Object.assign(new Error('The two passwords don’t match.'), { fields: { confirm: 'The two passwords don’t match.' } });
const WAIT = 30; // seconds between codes

function CheckEmail({ token, email, onDone, onBack }) {
  const toast = useToast();
  const [wait, setWait] = useState(WAIT);
  useEffect(() => {
    if (!wait) return undefined;
    const timer = setTimeout(() => setWait(wait - 1), 1_000);
    return () => clearTimeout(timer);
  }, [wait]);
  const { busy, error, fields, submit } = useSubmit(async ({ code }) => onDone(await api('POST', '/auth/sign-up/verify', { token, code: code.replace(/\s/g, '') })));
  const again = async () => {
    setWait(WAIT);
    try {
      await api('POST', '/auth/sign-up/resend', { token });
      toast('We sent a new code');
    } catch (problem) {
      toast(problem.message);
    }
  };
  return (
    <AuthFrame title="Check your email" intro={<>We sent a 6-digit code to <strong>{email}</strong>. If it’s not there in a minute, look in your spam folder.</>} scene="verify">
      <form onSubmit={submit} noValidate className="code-form">
        <Field label="Code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} error={fields.code} autoFocus />
        <FormError>{error}</FormError>
        <Button type="submit" size="large wide" busy={busy}>Verify email</Button>
      </form>
      <p className="auth-links">
        <button type="button" className="link" onClick={onBack}>Use a different email</button>
        <button type="button" className="link" onClick={again} disabled={wait > 0}>{wait ? `New code in ${wait}s` : 'Send a new code'}</button>
      </p>
    </AuthFrame>
  );
}

/** After a first visit to Google: only the username is missing. */
export function GoogleSignUp() {
  const { user, setUser } = useAccount();
  const { data, error: expired, loading } = useLoad('/auth/google/sign-up');
  const { busy, error, fields, submit } = useSubmit(async (values) => setUser((await api('POST', '/auth/google/sign-up', values)).user));
  if (user) return <Navigate to="/dashboard" replace />;
  if (loading) return <PageLoader />;
  if (expired) {
    return (
      <AuthFrame title="Let’s try that again" intro={expired.message} scene="reset">
        <div className="auth-links"><Button to="/sign-in">Back to sign in</Button></div>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame title="Pick a username" intro={<>Google confirmed <strong>{data.email}</strong>. This is the last step.</>} scene="signUp">
      <form onSubmit={submit} noValidate>
        <Field label="Full name" name="name" autoComplete="name" defaultValue={data.name} error={fields.name} />
        <Field label="Username" name="username" autoComplete="username" autoCapitalize="none" spellCheck="false" maxLength={20} defaultValue={data.username} hint="3 to 20 letters, numbers or underscores" error={fields.username} autoFocus />
        <FormError>{error}</FormError>
        <Button type="submit" size="large wide" busy={busy}>Create account</Button>
      </form>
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
    <AuthFrame title="Save your recovery code" intro="If you forget your password, this code lets you set a new one. We can’t show it again." scene={scene}>
      <div className="recovery">
        <code>{code}</code>
        <Button look="soft" onClick={copy}>{copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copied ? 'Copied' : 'Copy code'}</Button>
      </div>
      <Button size="large wide" onClick={() => navigate(destination, { replace: true })}>I saved it</Button>
    </AuthFrame>
  );
}
