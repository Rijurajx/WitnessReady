import { useEffect, useSyncExternalStore } from 'react';
import { buildOwnCase } from '../../../src/cases/own.js';
import { api } from './api.js';

// The case this visitor wrote. The browser keeps only its key; the case itself stays on the server until it expires.
const KEY = 'witnessready-own-case';
const NONE = { status: 'none', token: null, draft: null, caseFile: null, code: '', expiresAt: 0 };
const watchers = new Set();
let own = readKey() ? { ...NONE, status: 'waiting' } : NONE;

function readKey() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // storage is turned off, so the case lasts until the page closes
  }
}
function writeKey(token) {
  try {
    if (token) localStorage.setItem(KEY, token);
    else localStorage.removeItem(KEY);
  } catch {
    // nothing to do
  }
}
const set = (next) => {
  own = next;
  watchers.forEach((watcher) => watcher());
};
const ready = (token, { draft, code, expiresAt }) => set({ status: 'ready', token, draft, code, expiresAt, caseFile: buildOwnCase(draft) });

async function load() {
  if (own.status !== 'waiting' && own.status !== 'failed') return;
  const token = readKey();
  set({ ...NONE, status: 'loading' });
  try {
    ready(token, await api('POST', '/cases/open', { token }));
  } catch (error) {
    if (error.status === 404) {
      writeKey(null);
      set(NONE);
    } else set({ ...NONE, status: 'failed' });
  }
}

/** Saves an approved draft and forgets the one before it. */
export async function saveOwn(draft) {
  const before = own.token;
  const saved = await api('POST', '/cases', draft);
  writeKey(saved.token);
  ready(saved.token, saved);
  if (before) api('DELETE', '/cases', { token: before }).catch(() => {}); // it expires anyway
}
export async function deleteOwn() {
  await api('DELETE', '/cases', { token: own.token });
  writeKey(null);
  set(NONE);
}

/** status: none, waiting, loading, ready, failed */
export function useOwn() {
  const state = useSyncExternalStore((watcher) => (watchers.add(watcher), () => watchers.delete(watcher)), () => own);
  useEffect(() => {
    if (own.status === 'waiting') load();
  }, []);
  return { ...state, retry: load };
}
