import { ArrowRight, Eye, EyeOff, RotateCw } from 'lucide-react';
import { motion } from 'motion/react';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { Dots } from './Loader.jsx';

export const Logo = ({ to = '/' }) => (
  <Link to={to} className="logo" aria-label="WitnessReady home">
    <svg viewBox="4 6 24 20" aria-hidden="true">
      <g fill="currentColor">
        <circle cx="7" cy="10" r="1.9" />
        <circle cx="9.3" cy="16" r="1.9" />
        <circle cx="11.6" cy="22" r="1.9" />
        <circle cx="20.4" cy="22" r="1.9" />
        <circle cx="22.7" cy="16" r="1.9" />
        <circle cx="25" cy="10" r="1.9" />
      </g>
      <circle className="logo-spark" cx="16" cy="13" r="2.5" />
    </svg>
    <span>WitnessReady</span>
  </Link>
);

/** A pill button, or a link that looks like one when `to` is set. */
export function Button({ to, look = 'solid', size = '', busy = false, arrow = false, className = '', children, ...rest }) {
  const classes = `button ${look} ${size} ${busy ? 'is-busy' : ''} ${className}`;
  const inside = (
    <>
      <span className="button-label">
        {children}
        {arrow && <ArrowRight className="button-arrow" size={18} aria-hidden="true" />}
      </span>
      {busy && <Dots label="Working" />}
    </>
  );
  if (to) return <Link to={to} className={classes} {...rest}>{inside}</Link>;
  return <button type="button" className={classes} aria-disabled={busy || undefined} {...rest}>{inside}</button>;
}

export function Field({ label, name, type = 'text', error, hint, ...rest }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const secret = type === 'password';
  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className="field-box">
        <input
          id={id}
          name={name}
          type={secret && shown ? 'text' : type}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          {...rest}
        />
        {secret && (
          <button type="button" className="field-eye" onClick={() => setShown(!shown)} aria-label={shown ? 'Hide password' : 'Show password'}>
            {shown ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {(error || hint) && <p id={`${id}-note`} className="field-note">{error || hint}</p>}
    </div>
  );
}

export const FormError = ({ children }) => (children ? <p className="form-error" role="alert">{children}</p> : null);

/** Fades content up the first time it scrolls into view. */
export const Reveal = ({ delay = 0, as = 'div', children, ...rest }) => {
  const Tag = motion[as];
  return (
    <Tag initial={{ opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '0px 0px -80px' }} transition={{ duration: 0.8, delay, ease: [0.16, 1, 0.3, 1] }} {...rest}>
      {children}
    </Tag>
  );
};

export const LoadError = ({ error, retry }) => (
  <div className="card empty" role="alert">
    <h2>That didn’t load</h2>
    <p>{error.message}</p>
    <Button look="glass" onClick={retry}><RotateCw size={16} aria-hidden="true" /> Try again</Button>
  </div>
);

export const Speaker = ({ who }) => <span className={`speaker ${who.className}`}><i aria-hidden="true" />{who.name}</span>;
