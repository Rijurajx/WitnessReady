import { MotionConfig } from 'motion/react';
import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { Backdrop } from './components/Backdrop.jsx';
import { CrashScreen } from './components/CrashScreen.jsx';
import { PageLoader } from './components/Loader.jsx';
import { ToastProvider } from './components/Toast.jsx';
import { AccountProvider, useAccount } from './lib/account.jsx';
import { Landing } from './pages/Landing.jsx';

const page = (load, name) => lazy(() => load().then((module) => ({ default: module[name] })));
const auth = () => import('./pages/Auth.jsx');
const practice = () => import('./pages/Practice.jsx');
const create = () => import('./pages/Create.jsx');
const Safety = page(() => import('./pages/Safety.jsx'), 'Safety');
const Practice = page(practice, 'Practice');
const SignIn = page(auth, 'SignIn');
const SignUp = page(auth, 'SignUp');
const GoogleSignUp = page(auth, 'GoogleSignUp');
const Reset = page(auth, 'Reset');
const Shell = page(() => import('./pages/Shell.jsx'), 'Shell');
const Overview = page(() => import('./pages/Overview.jsx'), 'Overview');
const History = page(() => import('./pages/History.jsx'), 'History');
const HistoryDetail = page(() => import('./pages/HistoryDetail.jsx'), 'HistoryDetail');
const CaseFile = page(() => import('./pages/CaseFile.jsx'), 'CaseFile');
const PhoneLine = page(() => import('./pages/PhoneLine.jsx'), 'PhoneLine');
const Settings = page(() => import('./pages/Settings.jsx'), 'Settings');
const Create = page(create, 'Create');
const Invite = page(() => import('./pages/Invite.jsx'), 'Invite');
const NotFound = page(() => import('./pages/NotFound.jsx'), 'NotFound');

/** Fetches the two pages people open next, once this one has settled. */
function fetchNextPages() {
  const fetchThem = () => [practice, create].forEach((load) => load().catch(() => {})); // opening the page tries again
  const soon = () => (window.requestIdleCallback ? requestIdleCallback(fetchThem, { timeout: 2_000 }) : setTimeout(fetchThem, 500));
  if (document.readyState === 'complete') soon();
  else window.addEventListener('load', soon, { once: true });
}

export function App() {
  useEffect(fetchNextPages, []);
  return (
    <>
      <Backdrop />
      <CrashScreen>
        <MotionConfig reducedMotion="user" transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}>
          <BrowserRouter>
            <ToastProvider>
              <AccountProvider>
                <ScrollToTop />
                <Suspense fallback={<PageLoader />}>
                  <Routes>
                    <Route path="/" element={<Landing />} />
                    <Route path="/safety" element={<Safety />} />
                    <Route path="/practice" element={<Practice />} />
                    <Route path="/create" element={<Create />} />
                    <Route path="/invite/:code" element={<Invite />} />
                    <Route path="/sign-in" element={<SignIn />} />
                    <Route path="/sign-up" element={<SignUp />} />
                    <Route path="/sign-up/google" element={<GoogleSignUp />} />
                    <Route path="/reset" element={<Reset />} />
                    <Route element={<MembersOnly />}>
                      <Route path="/dashboard" element={<Shell />}>
                        <Route index element={<Overview />} />
                        <Route path="history" element={<History />} />
                        <Route path="history/:id" element={<HistoryDetail />} />
                        <Route path="case" element={<CaseFile />} />
                        <Route path="phone" element={<PhoneLine />} />
                        <Route path="settings" element={<Settings />} />
                      </Route>
                    </Route>
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </AccountProvider>
            </ToastProvider>
          </BrowserRouter>
        </MotionConfig>
      </CrashScreen>
    </>
  );
}

function MembersOnly() {
  const { user, loading } = useAccount();
  const { pathname } = useLocation();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/sign-in" replace state={{ from: pathname }} />;
  return <Outlet />;
}

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, hash]);
  return null;
}
