import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client';
import WebSocket from 'ws';
import { createApi } from '../src/api.js';
import { clientAddress } from '../src/limits.js';
import { OfflineModel } from '../src/model.js';
import { digest } from '../src/passwords.js';
import { createServer } from '../src/server.js';
import { Store } from '../src/store.js';
import { fakeTurso } from './support/fake-turso.js';

const PRACTICE = { caseId: 'bluebird-hours', startedAt: 1_798_650_000_000, durationMs: 90_000, completed: true, interruptions: 2, retried: false, stages: [{ stage: 'account', ms: 90_000 }] };
const person = (email) => ({ email, name: 'Sam', passwordHash: 'p', recoveryHash: 'r1' });

for (const place of ['memory', 'Turso']) {
  test(`accounts and history work in ${place}`, async (t) => {
    const store = new Store(place === 'Turso' ? (await fakeTurso(t)).config : {});
    t.after(() => store.close());
    const sam = await store.addUser(person('sam@example.com'));
    const eve = await store.addUser(person('eve@example.com'));
    assert.equal(await store.addUser(person('sam@example.com')), null);

    await store.addLogin(sam, 'laptop', Date.now() + 60_000);
    await store.addLogin(sam, 'expired', Date.now() - 1);
    assert.equal((await store.userByLogin('laptop')).email, 'sam@example.com');
    assert.equal(await store.userByLogin('expired'), null);

    const id = await store.addSession(sam, PRACTICE);
    await store.addSession(eve, PRACTICE);
    assert.deepEqual(await store.session(sam, id), { id, ...PRACTICE });
    assert.equal(await store.session(eve, id), null);

    const reset = { oldRecoveryHash: 'r1', recoveryHash: 'r2', passwordHash: 'p2' };
    assert.equal(await store.resetPassword(sam, { ...reset, oldRecoveryHash: 'wrong' }), false);
    assert.ok(await store.userByLogin('laptop'), 'a wrong code signs nobody out');
    assert.equal(await store.resetPassword(sam, reset), true);
    assert.equal(await store.resetPassword(sam, reset), false, 'the code works once');
    assert.equal(await store.userByLogin('laptop'), null);

    await store.deleteUser(sam);
    assert.equal((await store.sessions(sam)).length, 0);
    assert.equal(await store.addSession(sam, PRACTICE), null, 'nothing is saved for a deleted account');
    assert.equal((await store.sessions(eve)).length, 1);
  });
}

test('older databases gain the case column without losing practices', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'witnessready-'));
  t.after(() => rm(dir, { recursive: true }));
  const url = `file:${join(dir, 'old.db')}`;
  const before = new Store({ url });
  const sam = await before.addUser(person('sam@example.com'));
  await before.addSession(sam, { ...PRACTICE, stages: [{ stage: 'warnings', ms: 5 }] });
  before.close();
  const db = createClient({ url });
  await db.execute('ALTER TABLE sessions DROP COLUMN case_id');
  db.close();
  const after = new Store({ url });
  t.after(() => after.close());
  const [session] = await after.sessions(sam);
  assert.equal(session.caseId, 'lakeside-lateness');
  assert.deepEqual(session.stages, [{ stage: 'key_question', ms: 5 }]);
});

test('recovers when Turso was down at startup', async (t) => {
  const turso = await fakeTurso(t);
  turso.mode = 'down';
  const store = new Store(turso.config);
  t.after(() => store.close());
  await assert.rejects(store.ready());
  turso.mode = 'up';
  assert.ok(await store.addUser(person('sam@example.com')));
});

async function serve(store) {
  const api = createApi({ store, secureCookies: false });
  const server = createServer({ api, store, createModel: () => new OfflineModel() });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const host = `127.0.0.1:${server.address().port}`;
  const practice = async (cookie) => {
    const ws = new WebSocket(`ws://${host}/api/practice`, { headers: { origin: `http://${host}`, cookie } });
    const inbox = [];
    let wake = () => {};
    ws.on('message', (data) => (inbox.push(JSON.parse(data)), wake()));
    ws.on('error', () => {});
    const next = async () => {
      while (!inbox.length) await new Promise((resolve) => (wake = resolve));
      const message = inbox.shift();
      return message.type === 'voices' || message.more ? next() : message;
    };
    const say = (text) => (ws.send(JSON.stringify({ type: 'say', text })), next());
    return { next, say };
  };
  return { server, host, practice };
}
const toAccount = async (room) => {
  await room.next();
  for (const text of ['yes', 'ready', 'I do']) await room.say(text);
};

test('a stuck or broken database never holds up a hearing', async (t) => {
  for (const mode of ['stuck', 'down']) {
    const turso = await fakeTurso(t);
    turso.mode = mode;
    const store = new Store({ ...turso.config, timeoutMs: 300 });
    const { server, host, practice } = await serve(store);
    t.after(() => server.shutDown().then(() => store.close()));
    const start = performance.now();
    const room = await practice('witnessready=some-login');
    await toAccount(room);
    assert.ok(performance.now() - start < 280, 'the hearing did not wait');
    await room.say('stop');
    assert.equal((await room.next()).summary.id, null, 'it ends normally, unsaved');
    assert.equal((await fetch(`http://${host}/health`)).status, 200);
    assert.equal((await fetch(`http://${host}/api/me`, { headers: { cookie: 'witnessready=some-login' } })).status, 500);
    assert.deepEqual(await (await fetch(`http://${host}/api/me`)).json(), { user: null });
  }
});

test('a restart mid-practice keeps the account and saves the practice', async (t) => {
  const turso = await fakeTurso(t);
  const before = new Store(turso.config);
  const sam = await before.addUser(person('sam@example.com'));
  await before.addLogin(sam, digest('laptop'), Date.now() + 60_000);
  const first = await serve(before);
  const room = await first.practice('witnessready=laptop');
  await toAccount(room);
  await first.server.shutDown();
  before.close();

  const after = new Store(turso.config);
  const second = await serve(after);
  t.after(() => second.server.shutDown().then(() => after.close()));
  const { sessions } = await (await fetch(`http://${second.host}/api/sessions`, { headers: { cookie: 'witnessready=laptop' } })).json();
  assert.equal(sessions.length, 1, 'still signed in, and the practice was saved');
  assert.equal(sessions[0].completed, false);
});

test('visitors get their own rate limit behind a proxy', () => {
  const req = { headers: { 'x-forwarded-for': '203.0.113.7, 172.68.1.1, 10.0.0.5' }, socket: { remoteAddress: '10.0.0.9' } };
  assert.equal(clientAddress(req, 'first'), '203.0.113.7');
  assert.equal(clientAddress(req, 'last'), '10.0.0.5');
  assert.equal(clientAddress(req, false), '10.0.0.9');
});

test('written cases expire', async (t) => {
  const store = new Store();
  t.after(() => store.close());
  assert.ok(await store.addOwnCase('t1', '000001', { a: 1 }, Date.now() + 60_000));
  assert.equal(await store.addOwnCase('t2', '000001', { a: 2 }, Date.now() + 60_000), false, 'codes are unique');
  assert.deepEqual((await store.ownCaseByCode('000001')).draft, { a: 1 });
  await store.addOwnCase('t3', '000003', {}, Date.now() - 1);
  assert.equal(await store.ownCase('t3'), null);
  assert.equal(await store.ownCaseByCode('000003'), null);
});
