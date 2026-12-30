import { FolderOpen, History, LayoutGrid, LogOut, Phone, Settings } from 'lucide-react';
import { motion } from 'motion/react';
import { Suspense } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { PageLoader } from '../components/Loader.jsx';
import { useToast } from '../components/Toast.jsx';
import { Button, Logo } from '../components/ui.jsx';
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
      <aside className="sidebar">
        <Logo />
        <nav aria-label="Dashboard">
          {LINKS.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}>
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="nav-glow" className="nav-glow" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
                  <Icon size={20} aria-hidden="true" />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <Button to="/practice" look="glow" size="wide">Practice now</Button>
          <div className="who">
            <span className="avatar" aria-hidden="true">{user.name[0].toUpperCase()}</span>
            <span className="who-name"><strong>{user.name}</strong><small>{user.email}</small></span>
            <button type="button" className="icon-button" onClick={leave} aria-label="Sign out" title="Sign out"><LogOut size={18} /></button>
          </div>
        </div>
      </aside>
      <main id="main" className="stage">
        <Suspense fallback={<PageLoader />}>
          <motion.div key={pathname} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <Outlet />
          </motion.div>
        </Suspense>
      </main>
    </div>
  );
}
