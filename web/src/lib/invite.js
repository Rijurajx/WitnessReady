import { useEffect, useState } from 'react';
import { api } from './api.js';

/** What an invited person has left: { left, total }. Null for everyone else. Looks again each time `when` changes to something true. */
export function useInvite(when) {
  const [invite, setInvite] = useState(null);
  useEffect(() => {
    let current = true;
    setInvite(null);
    if (when) api('GET', '/invite').then((found) => current && setInvite(found.invite), () => {}); // the server checks again anyway
    return () => (current = false);
  }, [when]);
  return invite;
}

export const practices = (count) => `${count} ${count === 1 ? 'practice' : 'practices'}`;
