import { createContext, use, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

const Account = createContext(null);
export const useAccount = () => use(Account);

export function AccountProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api('GET', '/me')
      .then(({ user }) => setUser(user))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  const value = useMemo(
    () => ({
      user,
      loading,
      setUser,
      signOut: async () => {
        await api('POST', '/auth/sign-out');
        setUser(null);
      },
    }),
    [user, loading],
  );
  return <Account value={value}>{children}</Account>;
}
