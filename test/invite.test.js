import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
import { createApi } from '../src/api.js';
import { OfflineModel } from '../src/model.js';
import { digest } from '../src/passwords.js';
import { createServer } from '../src/server.js';
import { Store } from '../src/store.js';

async function setup(t, { inviteCode = 'try-it', store = new Store() } = {}) {
  const createModel = () => new OfflineModel();
  const api = createApi({ store, createModel, secureCookies: false, inviteCode });
  const server = createServer({ api, store, createModel });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.shutDown().then(() => store.close()));
  const host = `127.0.0.1:${server.address().port}`;
  const person = () => {
    let cookie = '';
    const call = async (method, path, body) => {
      const response = await fetch(`http://${host}/api${path}`, { method, headers: { origin: `http://${host}`, cookie }, body: body && JSON.stringify(body) });
      cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      return { status: response.status, set: response.headers.get('set-cookie'), ...(await response.json()) };
    };
    /** Runs a practice until `says` runs out, then stops. Returns the refusal, if there was one. */
    const practice = async (says) => {
      const ws = new WebSocket(`ws://${host}/api/practice`, { headers: { origin: `http://${host}`, cookie } });
      const left = [...says, 'stop'];
      let refusal = null;
      ws.on('message', (data) => {
        const message = JSON.parse(data);
        if (message.type === 'refused') refusal = message.reason;
        if (message.type === 'lines' && !message.more && left.length) ws.send(JSON.stringify({ type: 'say', text: left.shift() }));
      });
      await once(ws, 'close');
      return refusal;
    };
    return { call, practice, accept: (code = 'try-it') => call('POST', '/invite', { code }), left: async () => (await call('GET', '/invite')).invite?.left ?? null, token: () => cookie.split('=')[1] };
  };
  return { store, person };
}
const HEARING = ['yes', 'ready', 'I do'];

test('each invited person gets five practices, and false starts are free', async (t) => {
  const { person } = await setup(t);
  const [sam, eve, judge] = [person(), person(), person()];
  const looked = await sam.call('GET', '/invite?code=try-it');
  assert.deepEqual([looked.open, looked.total, looked.invite, looked.set], [true, 5, null, null], 'looking at the link uses nothing');
  assert.match((await sam.accept()).set, /HttpOnly; SameSite=Lax/);
  await eve.accept();

  assert.equal(await sam.practice([]), null);
  assert.equal(await sam.left(), 5, 'stopping before the hearing is free');
  for (let left = 4; left >= 0; left -= 1) {
    assert.equal(await sam.practice(HEARING), null);
    assert.equal(await sam.left(), left);
  }
  assert.match(await sam.practice(HEARING), /used all the practices/);
  assert.equal((await sam.accept()).invite.left, 0, 'opening the link again adds none');
  assert.equal(await eve.left(), 5, 'people are counted separately');

  for (let i = 0; i < 7; i += 1) assert.equal(await judge.practice(HEARING), null, 'everyone else can practice freely');
  assert.equal(await judge.left(), null);
});

test('the link opens only with the right code', async (t) => {
  const { person } = await setup(t);
  assert.equal((await person().call('GET', '/invite?code=wrong')).open, false);
  const wrong = await person().accept('wrong');
  assert.deepEqual([wrong.status, wrong.set], [404, null]);
  assert.equal((await person().accept('')).status, 400);

  const closed = (await setup(t, { inviteCode: undefined })).person;
  const unset = (await setup(t, { inviteCode: '' })).person;
  for (const who of [closed, unset]) assert.equal((await who().call('GET', '/invite?code=')).open, false, 'no code means no link');
});

test('an invite ends, and a broken database never blocks a hearing', async (t) => {
  const { store, person } = await setup(t);
  const sam = person();
  await sam.accept();
  store.guestUsed = async () => { throw new Error('down'); };
  store.countGuest = async () => { throw new Error('down'); };
  assert.equal(await sam.practice(HEARING), null);
  delete store.guestUsed;
  assert.equal(await sam.left(), 5);
  await store.addGuest(digest('old'), Date.now() - 1);
  assert.equal(await store.guestUsed(digest('old')), null);
  await store.tidy();
  assert.equal(await store.guestUsed(digest(sam.token())), 0, 'tidying keeps invites that are still running');
});
