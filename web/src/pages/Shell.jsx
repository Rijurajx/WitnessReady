import { FolderOpen, History, LayoutGrid, LogOut, Phone, Settings } from 'lucide-react';
import { motion } from 'motion/react';
import { Suspense } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { PageLoader } from '../components/Loader.jsx';
import { useToast } from '../components/Toast.jsx';
import { Logo } from '../components/ui.jsx';
import { useAccount } from '../lib/account.jsx';

const LINKS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutGrid, end: true },
  { to: '/dashboard/history', label: 'History', icon: History },
  { to: '/dashboard/case', label: 'Case file', icon: FolderOpen },
  { to: '/dashboard/phone', label: 'Phone line', icon: Phone },
  { to: '/dashboard/settings', label: 'Settings', icon: Settings },
];

export function Shell() {
  const { user, signOut } = useAccount();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const leave = () => signOut().then(() => navigate('/'), (error) => toast(error.message));
  return (
    <div className="shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="shell-top wrap">
        <Logo />
        <div className="glass">
          <span className="who">{user.username ?? user.name}</span>
          <button type="button" className="icon-button" onClick={leave} aria-label="Sign out" title="Sign out"><LogOut size={18} strokeWidth={1.5} /></button>
        </div>
      </header>
      {/* The page doesn’t fade as a whole: its glass panels pop in one by one instead. */}
      <main id="main" className="wrap" key={pathname}>
        <Suspense fallback={<PageLoader />}><Outlet /></Suspense>
      </main>
      <nav className="tabs glass" aria-label="Dashboard">
        {LINKS.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}>
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="tab-bubble" className="tab-bubble" transition={{ type: 'spring', stiffness: 320, damping: 21 }} />}
                <Icon size={19} strokeWidth={1.5} aria-hidden="true" />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
