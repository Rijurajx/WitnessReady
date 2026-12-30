import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useAccount } from '../lib/account.jsx';
import { Button, Logo } from './ui.jsx';

export function SiteFrame({ children }) {
  const { user, loading } = useAccount();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const check = () => setScrolled(window.scrollY > 24);
    check();
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, []);
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className={`nav ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="nav-pill">
          <Logo />
          <nav aria-label="Main">
            <Link to="/#moment">Try a moment</Link>
            <Link to="/#stages">The hearing</Link>
            <Link to="/safety">Safety</Link>
          </nav>
          <div className={`nav-actions ${loading ? 'is-loading' : ''}`}>
            {user ? (
              <Button to="/dashboard" size="small">Dashboard</Button>
            ) : (
              <>
                <Link className="nav-link" to="/sign-in">Sign in</Link>
                <Button to="/practice" size="small">Practice now</Button>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="footer">
        <div className="wrap footer-grid">
          <div>
            <Logo />
            <p>Hearing practice with a fictional case. Not legal advice, not a law firm, and not connected to any state agency.</p>
          </div>
          <nav aria-label="Footer">
            <Link to="/practice">Practice now</Link>
            <Link to="/safety">Safety and privacy</Link>
            <Link to={user ? '/dashboard' : '/sign-in'}>{user ? 'Dashboard' : 'Sign in'}</Link>
            <a href="https://github.com/Rijurajx/WitnessReady" target="_blank" rel="noreferrer">Source code</a>
          </nav>
        </div>
      </footer>
    </>
  );
}
