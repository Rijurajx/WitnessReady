import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApi } from '../src/api.js';
import { createGoogle } from '../src/google.js';
import { createMailer } from '../src/mailer.js';
import { hashPassword, digest } from '../src/passwords.js';
import { createServer } from '../src/server.js';
import { Store } from '../src/store.js';
import { fakeTurso } from './support/fake-turso.js';

const PASSWORD = 'correct horse battery';
const FORM = { name: 'Sam Lee', username: 'Sam_Lee', email: 'sam@example.com', password: PASSWORD, confirm: PASSWORD };

async function listen(t, handler) {
  const server = http.createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => (server.closeAllConnections(), server.close()));
  return `http://127.0.0.1:${server.address().port}`;
}
const readBody = async (req) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  return body;
};

async function setup(t, { mail = true, store } = {}) {
  store ??= new Store((await fakeTurso(t)).config);
  const outbox = [];
  const post = { status: 201 };
  const mailUrl = await listen(t, async (req, res) => {
    outbox.push({ key: req.headers['api-key'], ...JSON.parse(await readBody(req)) });
    res.writeHead(post.status, { 'content-type': 'application/json' }).end('{"code":"unauthorized"}');
  });
  // Google: remembers the challenge from the first step and checks it in the second, as the real one does.
  const visitor = { sub: 'g-1', email: 'sam@gmail.com', email_verified: true, name: 'Sam Lee' };
  const asked = {};
  const tokenUrl = await listen(t, async (req, res) => {
    const form = Object.fromEntries(new URLSearchParams(await readBody(req)));
    const proof = createHash('sha256').update(form.code_verifier).digest('base64url');
    if (form.code !== 'good' || proof !== asked.code_challenge || form.client_secret !== 'secret') return res.writeHead(400).end('{"error":"invalid_grant"}');
    const claims = { iss: 'https://accounts.google.com', aud: 'client', exp: Date.now() / 1000 + 60, nonce: asked.nonce, ...visitor };
    return res.end(JSON.stringify({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x` }));
  });
  const google = createGoogle({ clientId: 'client', clientSecret: 'secret', publicUrl: 'https://site.example', tokenUrl });
  const mailer = mail ? createMailer({ apiKey: 'key', from: 'hello@example.com', url: mailUrl }) : null;
  const server = createServer({ api: createApi({ store, mailer, google, secureCookies: false }) });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.shutDown().then(() => store.close()));
  const host = `http://127.0.0.1:${server.address().port}`;

  const browser = () => {
    const jar = new Map();
    const call = async (method, url, body) => {
      const response = await fetch(host + url, {
        method,
        redirect: 'manual',
        headers: { origin: host, cookie: [...jar].map((pair) => pair.join('=')).join('; ') },
        body: body && JSON.stringify(body),
      });
      for (const line of response.headers.getSetCookie()) {
        const [name, value] = line.split(';')[0].split(/=(.*)/);
        if (value) jar.set(name, value);
        else jar.delete(name);
      }
      const text = await response.text();
      return { status: response.status, location: response.headers.get('location'), ...(text ? JSON.parse(text) : {}) };
    };
    const withGoogle = async ({ next = '', code = 'good', state } = {}) => {
      const start = await call('GET', `/api/auth/google?next=${encodeURIComponent(next)}`);
      Object.assign(asked, Object.fromEntries(new URL(start.location).searchParams));
      return call('GET', `/api/auth/google/callback?code=${code}&state=${state ?? asked.state}`);
    };
    return { call, withGoogle, me: async () => (await call('GET', '/api/me')).user };
  };
  return { store, outbox, post, visitor, asked, browser, lastCode: () => outbox.at(-1).subject.slice(0, 6) };
}

test('an account starts only after the emailed code', async (t) => {
  const { browser, outbox, store, lastCode } = await setup(t);
  const sam = browser();
  const { verify, user } = await sam.call('POST', '/api/auth/sign-up', FORM);
  assert.equal(user, undefined);
  assert.equal(outbox[0].key, 'key');
  assert.deepEqual(outbox[0].to, [{ email: 'sam@example.com' }]);
  assert.doesNotMatch(JSON.stringify(outbox), /Sam Lee/i, 'nothing the visitor typed is mailed');
  assert.equal(await sam.me(), null);
  assert.equal(await store.userByEmail('sam@example.com'), null);

  const wrong = lastCode() === '000000' ? '111111' : '000000';
  assert.ok((await sam.call('POST', '/api/auth/sign-up/verify', { token: verify.token, code: wrong })).fields.code);
  const done = await sam.call('POST', '/api/auth/sign-up/verify', { token: verify.token, code: lastCode() });
  assert.equal(done.status, 200);
  assert.ok(done.recoveryCode);
  assert.deepEqual(await sam.me(), { name: 'Sam Lee', username: 'sam_lee', email: 'sam@example.com', emailVerified: true, google: false, hasPassword: true });
  assert.equal((await sam.call('POST', '/api/auth/sign-up/verify', { token: verify.token, code: lastCode() })).status, 410, 'works once');

  for (const login of ['SAM_LEE', 'Sam@Example.com']) {
    assert.equal((await browser().call('POST', '/api/auth/sign-in', { login, password: PASSWORD })).status, 200);
  }
  assert.ok((await browser().call('POST', '/api/auth/sign-up', { ...FORM, email: 'other@example.com' })).fields.username);
  assert.ok((await browser().call('POST', '/api/auth/sign-up', { ...FORM, username: 'other' })).fields.email);
});

test('codes run out of guesses, and a new one replaces the old', async (t) => {
  const { browser, store, lastCode } = await setup(t);
  const sam = browser();
  const { verify } = await sam.call('POST', '/api/auth/sign-up', FORM);
  const first = lastCode();
  const guess = (code) => sam.call('POST', '/api/auth/sign-up/verify', { token: verify.token, code });
  const wrong = first === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i += 1) assert.equal((await guess(wrong)).status, 400);
  assert.equal((await guess(first)).status, 429, 'even the right code is refused now');
  assert.equal((await sam.call('POST', '/api/auth/sign-up/resend', { token: verify.token })).status, 429, 'not straight away');
  await store.renewSignup(digest(verify.token), { codeHash: digest(`${verify.token}424242`), expiresAt: Date.now() + 60_000, maxSends: 4, waitMs: 0 });
  if (first !== '424242') assert.equal((await guess(first)).status, 400);
  assert.equal((await guess('424242')).status, 200);
});

test('says so when the email can’t be sent, and checks the form', async (t) => {
  const { browser, post } = await setup(t);
  post.status = 401;
  const failed = await browser().call('POST', '/api/auth/sign-up', FORM);
  assert.equal(failed.status, 502);
  assert.match(failed.error, /couldn’t send/);
  assert.ok((await browser().call('POST', '/api/auth/sign-up', { ...FORM, confirm: 'different one' })).fields.confirm);
  assert.ok((await browser().call('POST', '/api/auth/sign-up', { ...FORM, username: 'a@b.c' })).fields.username);
});

test('Google sign-up asks for a username, then signs in directly', async (t) => {
  const { browser, asked, outbox } = await setup(t);
  const sam = browser();
  assert.equal((await sam.withGoogle()).location, '/sign-up/google');
  assert.equal(asked.redirect_uri, 'https://site.example/api/auth/google/callback');
  assert.equal(asked.scope, 'openid email profile');
  assert.equal(await sam.me(), null);
  assert.deepEqual(
    (({ name, email, username }) => ({ name, email, username }))(await sam.call('GET', '/api/auth/google/sign-up')),
    { name: 'Sam Lee', email: 'sam@gmail.com', username: 'sam' },
  );
  assert.equal((await browser().call('GET', '/api/auth/google/sign-up')).status, 410, 'only for the browser that came from Google');
  const { user } = await sam.call('POST', '/api/auth/google/sign-up', { name: 'Sam Lee', username: 'sam' });
  assert.deepEqual(user, { name: 'Sam Lee', username: 'sam', email: 'sam@gmail.com', emailVerified: true, google: true, hasPassword: false });
  assert.equal(outbox.length, 0);

  const again = browser();
  assert.equal((await again.withGoogle({ next: '/dashboard/history' })).location, '/dashboard/history');
  assert.equal((await again.me()).username, 'sam');
  assert.equal((await browser().withGoogle({ next: 'https://evil.example' })).location, '/dashboard');
  assert.equal((await browser().call('POST', '/api/auth/sign-in', { login: 'sam', password: 'anything' })).status, 401, 'no password to guess');

  assert.equal((await sam.call('POST', '/api/me/password', { current: 'x', password: PASSWORD })).status, 403, 'Google keeps the password');
  assert.equal((await sam.call('POST', '/api/me/email', { email: 'new@example.com', password: PASSWORD })).status, 403, 'and the email');
});

test('a Google-only account is deleted by typing its email', async (t) => {
  const { browser } = await setup(t);
  const sam = browser();
  await sam.withGoogle();
  await sam.call('POST', '/api/auth/google/sign-up', { name: 'Sam', username: 'sam' });
  assert.equal((await sam.call('DELETE', '/api/me', { email: 'eve@gmail.com' })).status, 403);
  assert.equal((await sam.call('DELETE', '/api/me', { email: 'sam@gmail.com' })).status, 200);
  assert.equal(await sam.me(), null);
});

test('refuses a Google answer that does not belong to this sign-in', async (t) => {
  const { browser, visitor } = await setup(t);
  assert.equal((await browser().withGoogle({ state: 'forged' })).location, '/sign-in?problem=google');
  assert.equal((await browser().withGoogle({ code: 'bad' })).location, '/sign-in?problem=google');
  for (const lie of [{ aud: 'someone-else' }, { iss: 'https://evil.example' }, { exp: 1 }, { nonce: 'old' }, { email_verified: false }]) {
    Object.assign(visitor, lie);
    assert.equal((await browser().withGoogle()).location, '/sign-in?problem=google', JSON.stringify(lie));
    for (const key of Object.keys(lie)) delete visitor[key];
    visitor.email_verified = true;
  }
});

test('Google joins an existing account safely', async (t) => {
  const { browser, store, visitor, lastCode } = await setup(t);
  // Checked email: Google is added and the password stays.
  const sam = browser();
  const { verify } = await sam.call('POST', '/api/auth/sign-up', { ...FORM, email: 'sam@gmail.com' });
  await sam.call('POST', '/api/auth/sign-up/verify', { token: verify.token, code: lastCode() });
  const other = browser();
  assert.equal((await other.withGoogle()).location, '/dashboard');
  assert.deepEqual(await other.me(), { ...(await sam.me()), google: true });
  assert.equal((await other.me()).hasPassword, true);

  // Unchecked email: someone else may have made it, so their password and logins stop working.
  const id = await store.addUser({ email: 'eve@gmail.com', name: 'Mallory', passwordHash: await hashPassword(PASSWORD), recoveryHash: 'x' });
  const mallory = browser();
  await mallory.call('POST', '/api/auth/sign-in', { login: 'eve@gmail.com', password: PASSWORD });
  assert.ok(await mallory.me());
  Object.assign(visitor, { sub: 'g-2', email: 'eve@gmail.com' });
  const eve = browser();
  assert.equal((await eve.withGoogle()).location, '/dashboard');
  assert.equal((await store.userByEmail('eve@gmail.com')).id, id);
  assert.equal(await mallory.me(), null);
  assert.equal((await mallory.call('POST', '/api/auth/sign-in', { login: 'eve@gmail.com', password: PASSWORD })).status, 401);

  // An address Google doesn’t run: ask for the password instead of joining.
  await store.addUser({ email: 'kim@work.example', name: 'Kim', passwordHash: 'x.x', recoveryHash: 'x', emailVerified: true });
  Object.assign(visitor, { sub: 'g-3', email: 'kim@work.example' });
  assert.equal((await browser().withGoogle()).location, '/sign-in?problem=password');
});

test('accounts made before usernames keep working', async (t) => {
  const folder = mkdtempSync(path.join(tmpdir(), 'witness-'));
  t.after(() => rmSync(folder, { recursive: true }));
  const file = path.join(folder, 'old.db');
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password_hash TEXT NOT NULL,
    recovery_hash TEXT NOT NULL, created_at INTEGER NOT NULL) STRICT`);
  for (const who of ['old', 'older']) old.prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?)').run(who, `${who}@example.com`, 'Old', await hashPassword(PASSWORD), 'r', 1);
  old.close();

  const { browser } = await setup(t, { store: new Store({ url: `file:${file}` }) });
  const [one, two] = [browser(), browser()];
  assert.equal((await one.call('POST', '/api/auth/sign-in', { login: 'old@example.com', password: PASSWORD })).user.username, null);
  await two.call('POST', '/api/auth/sign-in', { login: 'older@example.com', password: PASSWORD });
  assert.equal((await one.call('PATCH', '/api/me', { name: 'Old Timer', username: 'oldie' })).user.username, 'oldie');
  assert.ok((await two.call('PATCH', '/api/me', { name: 'Older', username: 'oldie' })).fields.username);
  assert.equal((await one.call('PATCH', '/api/me', { name: 'Same Name', username: 'oldie' })).status, 200);
  const reopened = new Store({ url: `file:${file}` });
  assert.equal((await reopened.userByUsername('oldie')).name, 'Same Name', 'opening it again changes nothing');
  reopened.close();
});

test('changing the email needs the password and a code sent to the new address', async (t) => {
  const { browser, outbox, lastCode } = await setup(t);
  const [sam, eve] = [browser(), browser()];
  for (const [who, form] of [[sam, FORM], [eve, { ...FORM, username: 'eve', email: 'eve@example.com' }]]) {
    const { verify } = await who.call('POST', '/api/auth/sign-up', form);
    await who.call('POST', '/api/auth/sign-up/verify', { token: verify.token, code: lastCode() });
  }
  const ask = (email, password = PASSWORD) => sam.call('POST', '/api/me/email', { email, password });
  assert.ok((await ask('new@example.com', 'wrong password')).fields.password);
  assert.ok((await ask('eve@example.com')).fields.email);
  assert.ok((await ask('sam@example.com')).fields.email);
  assert.equal(outbox.length, 2, 'nothing was mailed for those');

  const { verify } = await ask('New@Example.com');
  const code = lastCode();
  assert.deepEqual(outbox.at(-1).to, [{ email: 'new@example.com' }]);
  assert.match(outbox.at(-1).htmlContent, /nothing will change/);
  assert.equal((await sam.me()).email, 'sam@example.com', 'not yet');
  const wrong = code === '000000' ? '111111' : '000000';
  assert.ok((await sam.call('POST', '/api/me/email/verify', { token: verify.token, code: wrong })).fields.code);
  assert.equal((await eve.call('POST', '/api/me/email/verify', { token: verify.token, code })).status, 410, 'not for another account');
  assert.equal((await browser().call('POST', '/api/auth/sign-up/verify', { token: verify.token, code })).status, 410, 'not for a sign-up');
  const { user } = await sam.call('POST', '/api/me/email/verify', { token: verify.token, code });
  assert.equal(user.email, 'new@example.com');
  assert.equal(user.emailVerified, true);
  assert.equal((await browser().call('POST', '/api/auth/sign-in', { login: 'new@example.com', password: PASSWORD })).status, 200);
  assert.equal((await browser().call('POST', '/api/auth/sign-in', { login: 'sam@example.com', password: PASSWORD })).status, 401);
});
