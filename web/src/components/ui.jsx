import { ArrowRight, Eye, EyeOff, RotateCw } from 'lucide-react';
import { motion } from 'motion/react';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { Dots } from './Loader.jsx';

export const Logo = ({ to = '/' }) => (
  <Link to={to} className="logo" aria-label="WitnessReady home">
    <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" aria-hidden="true">
      <circle cx="14" cy="14" r="12" strokeWidth="1" opacity=".55" />
      <ellipse cx="14" cy="18" rx="12" ry="8" strokeWidth="1" opacity=".55" />
      <ellipse cx="14" cy="21.5" rx="11.4" ry="4.5" strokeWidth="2.4" />
    </svg>
    <span>WitnessReady</span>
  </Link>
);

/** A bubble button, or a link that looks like one when `to` is set. Looks: solid, soft, danger. */
export function Button({ to, look = 'solid', size = '', busy = false, arrow = false, className = '', children, ...rest }) {
  const classes = `button ${look} ${size} ${busy ? 'is-busy' : ''} ${className}`;
  const inside = (
    <>
      <span className="button-label">
        {children}
        {arrow && <ArrowRight className="button-arrow" size={18} strokeWidth={1.75} aria-hidden="true" />}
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
            {shown ? <EyeOff size={18} strokeWidth={1.5} /> : <Eye size={18} strokeWidth={1.5} />}
          </button>
        )}
      </div>
      {(error || hint) && <p id={`${id}-note`} className="field-note">{error || hint}</p>}
    </div>
  );
}

export const FormError = ({ children }) => (children ? <p className="form-error" role="alert">{children}</p> : null);

export const SPRING = { type: 'spring', stiffness: 210, damping: 17, mass: 0.9 };

/**
 * A pane of frosted glass that pops in like a bubble.
 * The fade has to be on the pane itself: a fading parent would switch its frosting off.
 */
export const Glass = ({ as = 'div', delay = 0, className = '', children, ...rest }) => {
  const Tag = motion[as];
  return (
    <Tag
      className={`glass ${className}`}
      initial={{ opacity: 0, y: 34, scale: 0.9 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ ...SPRING, delay }}
      {...rest}
    >
      {children}
    </Tag>
  );
};

/** Text that rises out of the fog. */
export const Rise = ({ as = 'div', delay = 0, children, ...rest }) => {
  const Tag = motion[as];
  return (
    <Tag initial={{ opacity: 0, y: 22, filter: 'blur(10px)' }} whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }} viewport={{ once: true }} transition={{ duration: 0.9, delay, ease: [0.16, 1, 0.3, 1] }} {...rest}>
      {children}
    </Tag>
  );
};

export const LoadError = ({ error, retry }) => (
  <div className="glass panel is-centered" role="alert">
    <h2>That didn’t load</h2>
    <p>{error.message}</p>
    <Button look="soft" onClick={retry}><RotateCw size={16} strokeWidth={1.5} aria-hidden="true" /> Try again</Button>
  </div>
);

export const Speaker = ({ who }) => <span className={`speaker ${who.className}`}><i aria-hidden="true" />{who.name}</span>;
