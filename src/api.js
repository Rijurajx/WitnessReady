import { z } from 'zod';
import { RateLimit, clientAddress } from './limits.js';
import { checkPassword, digest, hashPassword, newRecoveryCode, newToken, recoveryDigest } from './passwords.js';

const LOGIN_DAYS = 14;
const MAX_BODY = 10_000;
const MINUTE = 60_000;

const email = z.string().trim().toLowerCase().max(200).pipe(z.email('Enter a valid email address.'));
const name = z.string().trim().min(1, 'Enter a name.').max(60, 'Use 60 characters or fewer.');
const newPassword = z.string().min(10, 'Use at least 10 characters.').max(200, 'Use 200 characters or fewer.');
const anyPassword = z.string().min(1, 'Enter your password.').max(200, 'That password is too long.');

const BODIES = {
  signUp: z.object({ name, email, password: newPassword }),
  signIn: z.object({ email, password: anyPassword }),
  reset: z.object({ email, recoveryCode: z.string().min(1, 'Enter your recovery code.').max(60), password: newPassword }),
  rename: z.object({ name }),
  changePassword: z.object({ current: anyPassword, password: newPassword }),
  deleteAccount: z.object({ password: anyPassword }),
};

class Refusal extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

/** The website's JSON API: accounts and practice history. */
export function createApi({ store, trustProxy = false, secureCookies = true, info = {}, log = () => {} }) {
  const cookieName = secureCookies ? '__Host-witnessready' : 'witnessready';
  const byAddress = new RateLimit(60, 15 * MINUTE);
  const byAccount = new RateLimit(10, 15 * MINUTE);
  const signUps = new RateLimit(10, 60 * MINUTE);

  const loginToken = (req) =>
    req.headers.cookie
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${cookieName}=`))
      ?.slice(cookieName.length + 1);

  /** Who is signed in, or null. Visitors without a login cookie never touch the database. */
  const userFor = async (req) => {
    const token = loginToken(req);
    return token ? store.userByLogin(digest(token)) : null;
  };

  const cookie = (value, maxAge) =>
    `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureCookies ? '; Secure' : ''}`;

  const logIn = async (res, userId) => {
    const token = newToken();
    await store.addLogin(userId, digest(token), Date.now() + LOGIN_DAYS * 24 * 60 * MINUTE);
    res.setHeader('set-cookie', cookie(token, LOGIN_DAYS * 24 * 60 * 60));
  };

  /** Limits password guesses, both from one address and against one account. */
  const guard = (req, account) => {
    if (!byAddress.allow(clientAddress(req, trustProxy)) || !byAccount.allow(account)) {
      throw new Refusal(429, 'Too many attempts. Wait 15 minutes and try again.');
    }
  };

  const signedIn = (route) => async (context) => {
    const user = await userFor(context.req);
    if (!user) throw new Refusal(401, 'Please sign in.');
    return route({ ...context, user });
  };

  const routes = {
    'GET /api/info': () => info,
    'GET /api/me': async ({ req }) => {
      const user = await userFor(req);
      return { user: user && publicUser(user) };
    },

    'POST /api/auth/sign-up': async ({ req, res, body }) => {
      const input = parse(BODIES.signUp, body);
      if (!signUps.allow(clientAddress(req, trustProxy))) throw new Refusal(429, 'Too many new accounts from here. Try again in an hour.');
      const recoveryCode = newRecoveryCode();
      const id = await store.addUser({
        email: input.email,
        name: input.name,
        passwordHash: await hashPassword(input.password),
        recoveryHash: recoveryDigest(recoveryCode),
      });
      if (!id) throw new Refusal(409, 'That email already has an account.', { email: 'That email already has an account. Sign in instead.' });
      await logIn(res, id);
      return { user: { name: input.name, email: input.email }, recoveryCode };
    },

    'POST /api/auth/sign-in': async ({ req, res, body }) => {
      const input = parse(BODIES.signIn, body);
      guard(req, input.email);
      const found = await store.userByEmail(input.email);
      if (!(await checkPassword(input.password, found?.password_hash))) throw new Refusal(401, "That email and password don't match.");
      await logIn(res, found.id);
      return { user: publicUser(found) };
    },

    'POST /api/auth/sign-out': async ({ req, res }) => {
      const token = loginToken(req);
      if (token) await store.removeLogin(digest(token));
      res.setHeader('set-cookie', cookie('', 0));
      return {};
    },

    'POST /api/auth/reset': async ({ req, res, body }) => {
      const input = parse(BODIES.reset, body);
      guard(req, input.email);
      const found = await store.userByEmail(input.email);
      const passwordHash = await hashPassword(input.password);
      const recoveryCode = newRecoveryCode();
      // The code works once. Using it hands out a new one.
      const done =
        found &&
        (await store.resetPassword(found.id, {
          oldRecoveryHash: recoveryDigest(input.recoveryCode),
          recoveryHash: recoveryDigest(recoveryCode),
          passwordHash,
        }));
      if (!done) throw new Refusal(401, "That email and recovery code don't match.");
      await logIn(res, found.id);
      return { user: publicUser(found), recoveryCode };
    },

    'PATCH /api/me': signedIn(async ({ user, body }) => {
      const input = parse(BODIES.rename, body);
      await store.rename(user.id, input.name);
      return { user: publicUser({ ...user, name: input.name }) };
    }),

    'POST /api/me/password': signedIn(async ({ req, res, user, body }) => {
      const input = parse(BODIES.changePassword, body);
      guard(req, user.email);
      if (!(await checkPassword(input.current, user.password_hash))) {
        throw new Refusal(403, 'Your current password is wrong.', { current: 'Your current password is wrong.' });
      }
      await store.setPassword(user.id, await hashPassword(input.password));
      await logIn(res, user.id);
      return {};
    }),

    'DELETE /api/me': signedIn(async ({ req, res, user, body }) => {
      const input = parse(BODIES.deleteAccount, body);
      guard(req, user.email);
      if (!(await checkPassword(input.password, user.password_hash))) {
        throw new Refusal(403, 'That password is wrong.', { password: 'That password is wrong.' });
      }
      await store.deleteUser(user.id);
      res.setHeader('set-cookie', cookie('', 0));
      return {};
    }),

    'GET /api/sessions': signedIn(async ({ user }) => ({ sessions: await store.sessions(user.id) })),
    'GET /api/sessions/:id': signedIn(async ({ user, id }) => {
      const session = await store.session(user.id, id);
      if (!session) throw new Refusal(404, 'That practice was not found.');
      return { session };
    }),
    'DELETE /api/sessions/:id': signedIn(async ({ user, id }) => {
      if (!(await store.deleteSession(user.id, id))) throw new Refusal(404, 'That practice was not found.');
      return {};
    }),
  };

  async function handle(req, res) {
    const send = (status, data) =>
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(data));
    try {
      const { pathname } = new URL(req.url, 'http://localhost');
      const [, id] = pathname.match(/^\/api\/sessions\/([\w-]{1,64})$/) ?? [];
      const route = routes[`${req.method} ${id ? '/api/sessions/:id' : pathname}`];
      if (!route) throw new Refusal(404, 'Not found.');
      const changes = req.method !== 'GET';
      if (changes && !sameOrigin(req)) throw new Refusal(403, 'This request came from another site.');
      const body = changes ? await readJson(req) : {};
      send(200, await route({ req, res, body, id }));
    } catch (error) {
      if (error instanceof Refusal) return send(error.status, { error: error.message, fields: error.fields });
      log('api error', error.name);
      if (!res.headersSent && !res.destroyed) send(500, { error: 'Something went wrong on our side. Please try again.' });
    }
  }

  return { handle, userFor };
}

const publicUser = ({ name, email }) => ({ name, email });

/** Browsers send Origin with every request that changes something, so a missing one is refused too. */
export function sameOrigin(req) {
  try {
    return new URL(req.headers.origin).host === req.headers.host;
  } catch {
    return false;
  }
}

function parse(schema, body) {
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  const fields = {};
  for (const issue of result.error.issues) fields[issue.path[0] ?? 'form'] ??= issue.message;
  throw new Refusal(400, 'Check the highlighted fields.', fields);
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Refusal(413, 'That request is too large.');
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Refusal(400, 'That request was not readable.');
  }
}
