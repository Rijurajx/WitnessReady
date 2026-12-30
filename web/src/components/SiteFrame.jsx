import { Link } from 'react-router';
import { useAccount } from '../lib/account.jsx';
import { Button, Logo } from './ui.jsx';

export function SiteFrame({ children }) {
  const { user, loading } = useAccount();
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="nav glass">
        <Logo />
        <nav aria-label="Main">
          <Link to="/#moment">Try a moment</Link>
          <Link to="/#hearing">The hearing</Link>
          <Link to="/safety">Safety</Link>
        </nav>
        <div className={`nav-actions ${loading ? 'is-loading' : ''}`}>
          {user ? (
            <Button to="/dashboard" size="small">Dashboard</Button>
          ) : (
            <>
              <Link className="nav-link" to="/sign-in">Sign in</Link>
              <Button to="/practice" size="small">Practice</Button>
            </>
          )}
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="footer wrap">
        <p>A practice tool with a made-up case. Not legal advice, and not connected to any state agency.</p>
        <nav aria-label="Footer">
          <Link to="/safety">Safety and privacy</Link>
          <a href="https://github.com/Rijurajx/WitnessReady" target="_blank" rel="noreferrer">Source code</a>
        </nav>
      </footer>
    </>
  );
}
