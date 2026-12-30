// Checks that the online database works: npm run check:database
// It adds one throwaway account, uses it, and deletes it again.
import { Store } from '../src/store.js';

const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env;
if (!url || !authToken) {
  console.error('Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in .env first.');
  process.exit(1);
}
const store = new Store({ url, authToken });
const email = `check-${Date.now()}@example.com`;
let id;
const check = async (name, run) => {
  const start = performance.now();
  if (!(await run())) throw new Error(`${name}: wrong answer`);
  console.log(`ok  ${name} (${Math.round(performance.now() - start)} ms)`);
};
try {
  await check('connect and create tables', async () => (await store.ready()) !== null);
  await check('add an account', async () => (id = await store.addUser({ email, name: 'Check', passwordHash: 'x', recoveryHash: 'old' })));
  await check('refuse the same email twice', async () => (await store.addUser({ email, name: 'Check', passwordHash: 'x', recoveryHash: 'y' })) === null);
  await check('sign in', async () => (await store.addLogin(id, `check-${id}`, Date.now() + 60_000), (await store.userByLogin(`check-${id}`))?.email === email));
  const practice = { startedAt: Date.now(), durationMs: 1000, completed: true, interruptions: 0, retried: false, stages: [{ stage: 'account', ms: 1000 }] };
  await check('save a practice', async () => (await store.addSession(id, practice)) && (await store.sessions(id))[0].startedAt === practice.startedAt);
  const reset = { oldRecoveryHash: 'old', recoveryHash: 'new', passwordHash: 'z' };
  await check('use a recovery code once', async () => (await store.resetPassword(id, reset)) && !(await store.resetPassword(id, reset)));
  await store.deleteUser(id);
  await check('delete everything again', async () => !(await store.userByEmail(email)) && !(await store.sessions(id)).length);
  id = null;
  console.log('The database works.');
} catch (error) {
  console.error(`Failed: ${error.code ?? error.name}: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (id) await store.deleteUser(id).catch(() => console.error(`Could not delete the test account ${email}`));
  store.close();
}
