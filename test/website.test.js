import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
import { createApi } from '../src/api.js';
import { OfflineModel } from '../src/model.js';
import { createServer } from '../src/server.js';
import { Store } from '../src/store.js';

const PASSWORD = 'correct horse battery';

async function setup(t, options = {}) {
  const store = new Store();
  const api = createApi({ store, createModel: () => new OfflineModel(), secureCookies: false, info: { phoneNumber: null, ai: false } });
  const server = createServer({ api, store, createModel: () => new OfflineModel(), ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.shutDown().then(() => store.close()));
  const host = `127.0.0.1:${server.address().port}`;

  /** A browser with its own cookies. */
  const browser = () => {
    let cookie = '';
    const call = async (method, path, body, headers = {}) => {
      const response = await fetch(`http://${host}${path}`, {
        method,
        headers: { origin: `http://${host}`, cookie, ...headers },
        body: body && JSON.stringify(body),
      });
      const set = response.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      return { status: response.status, set, ...(await response.json()) };
    };
    const practice = async (headers = {}, query = '') => {
      const ws = new WebSocket(`ws://${host}/api/practice${query}`, { headers: { origin: `http://${host}`, cookie, ...headers } });
      const inbox = [];
      let wake = () => {};
      ws.on('message', (data) => (inbox.push(JSON.parse(data)), wake()));
      const next = async () => {
        while (!inbox.length) await new Promise((resolve) => (wake = resolve));
        const message = inbox.shift();
        return message.type === 'voices' || message.more ? next() : message;
      };
      const say = (text) => (ws.send(JSON.stringify({ type: 'say', text })), next());
      const quiet = () => (ws.send(JSON.stringify({ type: 'quiet' })), next());
      await once(ws, 'open');
      return { ws, next, say, quiet };
    };
    return { call, practice, signUp: (email = 'sam@example.com') => call('POST', '/api/auth/sign-up', { name: 'Sam', username: email.trim().split('@')[0], email, password: PASSWORD, confirm: PASSWORD }), cookie: () => cookie };
  };
  return { host, store, browser };
}

async function toTestimony(room) {
  await room.next();
  for (const text of ['yes', 'ready', 'I do', 'My bus broke down on November 14.', 'I called at 8:50.', 'One written warning, on October 6.']) await room.say(text);
  return room.say('No, only the bus.');
}

test('sign up, sign out and sign in', async (t) => {
  const { browser } = await setup(t);
  const sam = browser();
  const created = await sam.signUp('  Sam@Example.com ');
  assert.equal(created.status, 200);
  assert.match(created.recoveryCode, /^(\w{5}-){4}\w{5}$/);
  assert.match(created.set, /HttpOnly; SameSite=Lax/);
  assert.deepEqual((await sam.call('GET', '/api/me')).user, { name: 'Sam', username: 'sam', email: 'sam@example.com', emailVerified: false, google: false, hasPassword: true });

  const old = sam.cookie();
  await sam.call('POST', '/api/auth/sign-out');
  assert.equal((await sam.call('GET', '/api/me')).user, null);
  assert.equal((await browser().call('GET', '/api/me', null, { cookie: old })).user, null, 'the old cookie no longer works');

  const wrong = await sam.call('POST', '/api/auth/sign-in', { login: 'sam@example.com', password: 'wrong password' });
  const unknown = await sam.call('POST', '/api/auth/sign-in', { login: 'who@example.com', password: PASSWORD });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.error, unknown.error, 'does not reveal which emails have accounts');
  assert.equal((await sam.call('POST', '/api/auth/sign-in', { login: 'SAM@example.com', password: PASSWORD })).status, 200);
});

test('explains bad input field by field', async (t) => {
  const { browser } = await setup(t);
  const bad = await browser().call('POST', '/api/auth/sign-up', { name: ' ', username: 'a b', email: 'nope', password: 'short' });
  assert.equal(bad.status, 400);
  assert.deepEqual(Object.keys(bad.fields).sort(), ['confirm', 'email', 'name', 'password', 'username']);
  await browser().signUp();
  assert.equal((await browser().signUp()).status, 409);
});

test('a recovery code works once and signs out other devices', async (t) => {
  const { browser } = await setup(t);
  const sam = browser();
  const { recoveryCode } = await sam.signUp();
  const reset = (code) => browser().call('POST', '/api/auth/reset', { email: 'sam@example.com', recoveryCode: code, password: 'a brand new password' });
  assert.equal((await reset('AAAAA-AAAAA')).status, 401);
  const done = await reset(recoveryCode.toLowerCase());
  assert.equal(done.status, 200);
  assert.notEqual(done.recoveryCode, recoveryCode);
  assert.equal((await reset(recoveryCode)).status, 401);
  assert.equal((await sam.call('GET', '/api/me')).user, null);
});

test('limits password guesses', async (t) => {
  const { browser } = await setup(t);
  await browser().signUp();
  const guesses = [];
  for (let i = 0; i < 11; i += 1) guesses.push((await browser().call('POST', '/api/auth/sign-in', { login: 'sam@example.com', password: `guess ${i}` })).status);
  assert.deepEqual([guesses[9], guesses[10]], [401, 429]);
});

test('refuses requests from other sites', async (t) => {
  const { browser, host } = await setup(t);
  const sam = browser();
  await sam.signUp();
  assert.equal((await sam.call('PATCH', '/api/me', { name: 'Eve' }, { origin: 'https://evil.example' })).status, 403);
  for (const headers of [{ origin: 'https://evil.example' }, {}]) {
    const [error] = await once(new WebSocket(`ws://${host}/api/practice`, { headers }), 'error');
    assert.match(error.message, /403/);
  }
});

test('changing a password and deleting an account need the current password', async (t) => {
  const { browser } = await setup(t);
  const sam = browser();
  const phone = browser();
  await sam.signUp();
  await phone.call('POST', '/api/auth/sign-in', { login: 'sam@example.com', password: PASSWORD });
  assert.equal((await sam.call('POST', '/api/me/password', { current: 'wrong', password: 'another password' })).status, 403);
  assert.equal((await sam.call('POST', '/api/me/password', { current: PASSWORD, password: 'another password' })).status, 200);
  assert.ok((await sam.call('GET', '/api/me')).user, 'this device stays signed in');
  assert.equal((await phone.call('GET', '/api/me')).user, null, 'other devices are signed out');
  assert.equal((await sam.call('DELETE', '/api/me', { password: 'wrong' })).status, 403);
  assert.equal((await sam.call('DELETE', '/api/me', { password: 'another password' })).status, 200);
  assert.equal((await sam.call('GET', '/api/me')).user, null);
});

test('a finished practice is saved without the caller\'s words', async (t) => {
  const { browser, store } = await setup(t);
  const sam = browser();
  await sam.signUp();
  const room = await sam.practice();
  assert.equal((await toTestimony(room)).stage, 'employer_testimony');
  const after = await room.say('That is not true!');
  assert.match(after.lines[0].text, /Please wait/);
  assert.equal(after.stage, 'response');
  await room.say('We only talked about the holiday schedule.');
  assert.equal((await room.say('Was anyone else there?')).lines[0].source, 'fictional_case');
  await room.say('no');
  const feedback = await room.say('no');
  assert.equal(feedback.stage, 'retry');
  await room.say('no');
  const { type, summary } = await room.next();
  assert.equal(type, 'ended');
  assert.equal(summary.completed, true);
  assert.equal(summary.interruptions, 1);

  const { sessions } = await sam.call('GET', '/api/sessions');
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].caseId, 'lakeside-lateness');
  assert.deepEqual(sessions[0].stages.map((s) => s.stage), ['consent', 'briefing', 'oath', 'account', 'follow_up', 'key_question', 'cross_question', 'employer_testimony', 'response', 'question', 'closing', 'retry']);
  assert.doesNotMatch(JSON.stringify(sessions), /bus|holiday|written/i);

  const eve = browser();
  await eve.signUp('eve@example.com');
  assert.equal((await eve.call('GET', `/api/sessions/${summary.id}`)).status, 404, 'other people cannot open it');
  assert.equal((await eve.call('DELETE', `/api/sessions/${summary.id}`)).status, 404);
  assert.equal((await sam.call('DELETE', `/api/sessions/${summary.id}`)).status, 200);
  assert.equal((await store.sessions('nobody')).length, 0);
});

test('staying quiet lets the employer finish, and guests are not saved', async (t) => {
  const { browser } = await setup(t);
  const room = await browser().practice();
  await toTestimony(room);
  const rest = await room.quiet();
  assert.match(rest.lines[0].text, /October 28 I sat Jordan down/);
  await room.say('stop');
  const { summary } = await room.next();
  assert.equal(summary.id, null);
  assert.equal(summary.completed, false);
  assert.equal(summary.interruptions, 0);
});

test('closing the page early keeps the practice, but not one that never began', async (t) => {
  const { browser } = await setup(t);
  const sam = browser();
  await sam.signUp();
  const early = await sam.practice();
  await early.next();
  early.ws.close();
  const room = await sam.practice();
  await toTestimony(room);
  room.ws.close();
  let sessions = [];
  for (let i = 0; i < 50 && !sessions.length; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    ({ sessions } = await sam.call('GET', '/api/sessions'));
  }
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].completed, false);
});

test('a visitor can choose the case, but not one that does not exist', async (t) => {
  const { browser, host } = await setup(t);
  const room = await browser().practice({}, '?case=northline-phone');
  await room.next();
  assert.match((await room.say('yes')).lines[0].text, /You are Casey Moreno/);
  await room.say('stop');
  assert.equal((await room.next()).summary.caseId, 'northline-phone');
  const [error] = await once(new WebSocket(`ws://${host}/api/practice?case=nope`, { headers: { origin: `http://${host}` } }), 'error');
  assert.match(error.message, /404/);
});

test('ends idle practices and turns people away when full', async (t) => {
  const { browser } = await setup(t, { maxPractices: 1, practiceLimits: { idle: 150 } });
  const room = await browser().practice();
  await room.next();
  assert.equal((await (await browser().practice()).next()).type, 'refused');
  assert.match((await room.next()).lines[0].text, /Goodbye/);
  assert.equal((await room.next()).type, 'ended');
});

test('ignores malformed practice messages', async (t) => {
  const { browser } = await setup(t);
  const room = await browser().practice();
  await room.next();
  for (const junk of ['not json', 'null', '{"type":"say","text":5}', '{"type":"quiet"}']) room.ws.send(junk);
  assert.equal((await room.say('yes')).stage, 'briefing');
});

const OWN = { real: true, ended: 'quit', role: 'manager', voice: 'woman', facts: [{ date: 'May 3', text: 'You asked for a mask.' }], claims: ['The worker never asked.'], answers: {} };

test('a visitor can draft, save, practice and delete their own case', async (t) => {
  const { browser, store } = await setup(t);
  const guest = browser();
  const draft = await guest.call('POST', '/api/cases/draft', { real: true, ended: 'quit', role: 'manager', voice: 'woman', happened: 'I asked for a mask on May 3.', employerSays: 'She says I never asked.' });
  assert.equal(draft.status, 200);
  assert.equal(draft.claims[0].text, 'The worker never asked.');

  const saved = await guest.call('POST', '/api/cases', OWN);
  assert.match(saved.code, /^\d{6}$/);
  assert.equal((await guest.call('POST', '/api/cases/open', { token: saved.token })).draft.claims[0], 'The worker never asked.');
  assert.equal((await guest.call('POST', '/api/cases/open', { token: saved.code })).status, 404, 'the short code does not open it on the website');

  const room = await guest.practice({}, '?case=own');
  room.ws.send(JSON.stringify({ type: 'open', token: saved.token }));
  assert.match((await room.next()).lines[0].text, /the case you wrote/);
  assert.match((await room.say('yes')).lines[0].text, /May 3\. You asked for a mask/);
  await room.say('stop');
  assert.equal((await room.next()).summary.caseId, 'own');

  await guest.call('DELETE', '/api/cases', { token: saved.token });
  assert.equal(await store.ownCaseByCode(saved.code), null);
  const gone = await guest.practice({}, '?case=own');
  gone.ws.send(JSON.stringify({ token: saved.token }));
  assert.equal((await gone.next()).type, 'refused');
});

test('bad cases are explained field by field', async (t) => {
  const { browser } = await setup(t);
  const bad = await browser().call('POST', '/api/cases', { ...OWN, facts: [], claims: ['Call 312-555-0142'] });
  assert.equal(bad.status, 400);
  assert.match(bad.fields.claims, /phone number/);
  assert.ok(bad.fields.facts);
});
