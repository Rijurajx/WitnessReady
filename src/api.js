import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { Approved, Description, draftCase } from './drafting.js';
import { RateLimit, clientAddress } from './limits.js';
import { checkPassword, digest, hashPassword, newEmailCode, newRecoveryCode, newToken, recoveryDigest } from './passwords.js';

const LOGIN_DAYS = 14;
const MAX_BODY = 40_000;
const MINUTE = 60_000;
const OWN_CASE_LIFE = 48 * 60 * MINUTE;
const INVITE = { practices: 5, days: 60 }; // for each person who opens the invite link
const CODE = { life: 15 * MINUTE, maxTries: 5, maxSends: 4, waitMs: 30_000 };

const email = z.string().trim().toLowerCase().max(200).pipe(z.email('Enter a valid email address.'));
const name = z.string().trim().min(1, 'Enter a name.').max(60, 'Use 60 characters or fewer.');
const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z][a-z0-9_]{2,19}$/, 'Use 3 to 20 letters, numbers or underscores, starting with a letter.');
const newPassword = z.string().min(10, 'Use at least 10 characters.').max(200, 'Use 200 characters or fewer.');
const anyPassword = z.string().min(1, 'Enter your password.').max(200, 'That password is too long.');

const BODIES = {
  signUp: z
    .object({ name, username, email, password: newPassword, confirm: z.string() })
    .refine((form) => form.password === form.confirm, { path: ['confirm'], error: 'The two passwords don’t match.' }),
  signUpToken: z.object({ token: z.string().min(1).max(100) }),
  verify: z.object({ token: z.string().min(1).max(100), code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digits from the email.') }),
  googleFinish: z.object({ name, username }),
  signIn: z.object({ login: z.string().trim().toLowerCase().min(1, 'Enter your username or email.').max(200), password: anyPassword }),
  reset: z.object({ email, recoveryCode: z.string().min(1, 'Enter your recovery code.').max(60), password: newPassword }),
  rename: z.object({ name, username }),
  changePassword: z.object({ current: anyPassword, password: newPassword }),
  changeEmail: z.object({ email, password: anyPassword }),
  deleteAccount: z.object({ password: anyPassword }),
  deleteGoogleAccount: z.object({ email }),
  ownCase: z.object({ token: z.string().min(1).max(100) }),
  invite: z.object({ code: z.string().min(1).max(100) }),
};

class Refusal extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

/**
 * The website's JSON API: accounts and practice history.
 * Without a `mailer`, emails go unchecked. Without `google`, there is no Google sign-in. Without `inviteCode`, the invite link is closed.
 */
export function createApi({ store, createModel, mailer = null, google = null, inviteCode = '', trustProxy = false, secureCookies = true, info = {}, log = () => {} }) {
  const cookieName = secureCookies ? '__Host-witnessready' : 'witnessready';
  const googleCookie = `${cookieName}-google`; // holds the sign-in’s secrets while the visitor is at Google
  const signupCookie = `${cookieName}-signup`; // points to a Google sign-up that still needs a username
  const guestCookie = `${cookieName}-guest`; // given to people who open the invite link
  const invites = new RateLimit(30, 60 * MINUTE);
  const byAddress = new RateLimit(60, 15 * MINUTE);
  const byAccount = new RateLimit(10, 15 * MINUTE);
  const signUps = new RateLimit(10, 60 * MINUTE);
  const drafts = new RateLimit(15, 60 * MINUTE);
  const ownCases = new RateLimit(20, 60 * MINUTE);
  const codesPerEmail = new RateLimit(5, 60 * MINUTE);

  const readCookie = (req, name) =>
    req.headers.cookie
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${name}=`))
      ?.slice(name.length + 1);
  const loginToken = (req) => readCookie(req, cookieName);

  /** Who is signed in, or null. Visitors without a login cookie never touch the database. */
  const userFor = async (req) => {
    const token = loginToken(req);
    return token ? store.userByLogin(digest(token)) : null;
  };

  /** What an invited person has left, or null for everyone else, who can practice freely. */
  const inviteFor = async (req) => {
    const token = readCookie(req, guestCookie);
    const used = token ? await store.guestUsed(digest(token)) : null;
    return used === null ? null : { left: Math.max(0, INVITE.practices - used), total: INVITE.practices };
  };
  const countPractice = async (req) => {
    const token = readCookie(req, guestCookie);
    if (token) await store.countGuest(digest(token));
  };
  const isInvited = (req) => Boolean(readCookie(req, guestCookie));
  const opensInvite = (code) => Boolean(inviteCode) && code === inviteCode;

  const setCookie = (res, name, value, seconds) =>
    res.appendHeader('set-cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secureCookies ? '; Secure' : ''}`);

  const logIn = async (res, userId) => {
    const token = newToken();
    await store.addLogin(userId, digest(token), Date.now() + LOGIN_DAYS * 24 * 60 * MINUTE);
    setCookie(res, cookieName, token, LOGIN_DAYS * 24 * 60 * 60);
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

  const refuseTaken = async (input) => {
    if (await store.userByEmail(input.email)) {
      throw new Refusal(409, 'That email already has an account.', { email: 'That email already has an account. Sign in instead.' });
    }
    if (await store.userByUsername(input.username)) {
      throw new Refusal(409, 'That username is taken.', { username: 'That username is taken. Try another.' });
    }
  };
  /** Creates the account and signs in. Returns what the page needs next. */
  const open = async (res, details) => {
    const recoveryCode = newRecoveryCode();
    const id = await store.addUser({ ...details, recoveryHash: recoveryDigest(recoveryCode) });
    if (!id) {
      await refuseTaken(details);
      throw new Refusal(409, 'That account already exists. Try signing in.');
    }
    await logIn(res, id);
    return { user: publicUser(await store.userByEmail(details.email)), recoveryCode };
  };
  const mailCode = async (to, code, purpose) => {
    try {
      await mailer.sendCode(to, code, purpose);
    } catch (error) {
      log('email not sent', error.code ?? error.name);
      throw new Refusal(502, 'We couldn’t send the email just now. Please try again in a minute.');
    }
  };
  const googleSignup = async (req) => {
    const token = readCookie(req, signupCookie);
    const signup = token ? await store.signup(digest(token)) : null;
    if (!signup?.google_id) throw new Refusal(410, 'That sign-up has expired. Continue with Google again.');
    return signup;
  };
  const moveEmail = async (user, address, verified) => {
    if (!(await store.changeEmail(user.id, address, verified))) throw new Refusal(409, EMAIL_TAKEN);
    return { user: publicUser(await store.userByEmail(address)) };
  };
  const EMAIL_TAKEN = 'That email already has an account.';
  const GOOGLE_EMAIL = 'Your email comes from Google, so it can’t be changed here.';
  const WRONG_CODE = 'That code isn’t right. Check the newest email.';
  const STALE = 'That code has expired. Please sign up again.';

  const routes = {
    'GET /api/info': () => info,
    'GET /api/me': async ({ req }) => {
      const user = await userFor(req);
      return { user: user && publicUser(user) };
    },

    'POST /api/auth/sign-up': async ({ req, res, body }) => {
      const { confirm, ...input } = parse(BODIES.signUp, body);
      if (!signUps.allow(clientAddress(req, trustProxy))) throw new Refusal(429, 'Too many new accounts from here. Try again in an hour.');
      await refuseTaken(input);
      const details = { email: input.email, username: input.username, name: input.name, passwordHash: await hashPassword(input.password) };
      if (!mailer) return open(res, details);

      if (!codesPerEmail.allow(input.email)) throw new Refusal(429, 'We’ve sent several codes to that email. Try again in an hour.');
      const [token, code] = [newToken(), newEmailCode()];
      await store.addSignup({ ...details, tokenHash: digest(token), codeHash: digest(token + code), expiresAt: Date.now() + CODE.life });
      await mailCode(input.email, code);
      return { verify: { token, email: input.email } };
    },

    'POST /api/auth/sign-up/verify': async ({ res, body }) => {
      const { token, code } = parse(BODIES.verify, body);
      const key = digest(token);
      const signup = await store.signup(key);
      if (!signup?.code_hash) throw new Refusal(410, STALE);
      if (!(await store.trySignup(key, CODE.maxTries))) throw new Refusal(429, 'Too many wrong codes. Ask for a new one.');
      if (signup.code_hash !== digest(token + code)) throw new Refusal(400, WRONG_CODE, { code: WRONG_CODE });
      if (!(await store.removeSignup(key))) throw new Refusal(410, STALE);
      return open(res, { email: signup.email, username: signup.username, name: signup.name, passwordHash: signup.password_hash, emailVerified: true });
    },

    'POST /api/auth/sign-up/resend': async ({ body }) => {
      const { token } = parse(BODIES.signUpToken, body);
      const key = digest(token);
      const signup = await store.signup(key);
      if (!mailer || !signup?.code_hash) throw new Refusal(410, STALE);
      const code = newEmailCode();
      const renewed = await store.renewSignup(key, { codeHash: digest(token + code), expiresAt: Date.now() + CODE.life, ...CODE });
      if (!renewed) throw new Refusal(429, 'We just sent a code. Check your spam folder, or wait a moment.');
      await mailCode(signup.email, code);
      return {};
    },

    'GET /api/auth/google': ({ req, res }) => {
      if (!google) throw new Refusal(404, 'Not found.');
      const next = new URL(req.url, 'http://localhost').searchParams.get('next') ?? '';
      const { url, secrets } = google.begin();
      setCookie(res, googleCookie, `${secrets}.${Buffer.from(inside(next)).toString('base64url')}`, 10 * 60);
      return { redirect: url };
    },

    'GET /api/auth/google/callback': async ({ req, res }) => {
      if (!google) throw new Refusal(404, 'Not found.');
      const query = new URL(req.url, 'http://localhost').searchParams;
      const secrets = readCookie(req, googleCookie) ?? '';
      setCookie(res, googleCookie, '', 0);
      if (query.get('error')) return { redirect: '/sign-in' }; // they changed their mind
      try {
        if (!byAddress.allow(clientAddress(req, trustProxy))) return { redirect: '/sign-in?problem=busy' };
        const person = await google.finish({ code: query.get('code'), state: query.get('state'), secrets });
        const next = inside(Buffer.from(secrets.split('.')[3] ?? '', 'base64url').toString('utf8'));
        let user = await store.userByGoogle(person.id);
        if (!user) {
          user = await store.userByEmail(person.email);
          if (user && (user.google_id || !person.ownsMailbox)) return { redirect: '/sign-in?problem=password' };
          if (user?.email_verified) await store.linkGoogle(user.id, person.id);
          else if (user) await store.claimWithGoogle(user.id, person.id, recoveryDigest(newRecoveryCode()));
        }
        if (user) {
          await logIn(res, user.id);
          return { redirect: next };
        }
        const token = newToken();
        await store.addSignup({ tokenHash: digest(token), email: person.email, name: person.name.trim().slice(0, 60), googleId: person.id, expiresAt: Date.now() + 30 * MINUTE });
        setCookie(res, signupCookie, token, 30 * 60);
        return { redirect: '/sign-up/google' };
      } catch (error) {
        log('google sign-in failed', error.code ?? error.message);
        return { redirect: '/sign-in?problem=google' };
      }
    },

    // A first Google sign-in still needs a username.
    'GET /api/auth/google/sign-up': async ({ req }) => {
      const signup = await googleSignup(req);
      const guess = signup.email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^[^a-z]+/, '').slice(0, 20);
      const free = username.safeParse(guess).success && !(await store.userByUsername(guess));
      return { name: signup.name, email: signup.email, username: free ? guess : '' };
    },
    'POST /api/auth/google/sign-up': async ({ req, res, body }) => {
      const input = parse(BODIES.googleFinish, body);
      const signup = await googleSignup(req);
      if (await store.userByUsername(input.username)) throw new Refusal(409, 'That username is taken.', { username: 'That username is taken. Try another.' });
      if (!(await store.removeSignup(signup.token_hash))) throw new Refusal(410, 'That sign-up has expired. Continue with Google again.');
      const { user } = await open(res, { ...input, email: signup.email, googleId: signup.google_id, emailVerified: true });
      setCookie(res, signupCookie, '', 0);
      return { user };
    },

    'POST /api/auth/sign-in': async ({ req, res, body }) => {
      const input = parse(BODIES.signIn, body);
      const found = await (input.login.includes('@') ? store.userByEmail(input.login) : store.userByUsername(input.login));
      guard(req, found?.id ?? input.login);
      if (!(await checkPassword(input.password, found?.password_hash))) throw new Refusal(401, "That sign-in and password don't match.");
      await logIn(res, found.id);
      return { user: publicUser(found) };
    },

    'POST /api/auth/sign-out': async ({ req, res }) => {
      const token = loginToken(req);
      if (token) await store.removeLogin(digest(token));
      setCookie(res, cookieName, '', 0);
      return {};
    },

    'POST /api/auth/reset': async ({ req, res, body }) => {
      const input = parse(BODIES.reset, body);
      const found = await store.userByEmail(input.email);
      guard(req, found?.id ?? input.email);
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
      return { user: publicUser(await store.userByEmail(input.email)), recoveryCode };
    },

    'PATCH /api/me': signedIn(async ({ user, body }) => {
      const input = parse(BODIES.rename, body);
      if (!(await store.rename(user.id, input))) throw new Refusal(409, 'That username is taken.', { username: 'That username is taken. Try another.' });
      return { user: publicUser({ ...user, ...input }) };
    }),

    'POST /api/me/password': signedIn(async ({ req, res, user, body }) => {
      if (!user.password_hash) throw new Refusal(403, 'You sign in with Google, so there is no password to change.');
      const input = parse(BODIES.changePassword, body);
      guard(req, user.id);
      if (!(await checkPassword(input.current, user.password_hash))) {
        throw new Refusal(403, 'Your current password is wrong.', { current: 'Your current password is wrong.' });
      }
      await store.setPassword(user.id, await hashPassword(input.password));
      await logIn(res, user.id);
      return {};
    }),

    // The address changes only once a code sent to the new one comes back.
    'POST /api/me/email': signedIn(async ({ req, user, body }) => {
      if (user.google_id || !user.password_hash) throw new Refusal(403, GOOGLE_EMAIL);
      const input = parse(BODIES.changeEmail, body);
      guard(req, user.id);
      if (!(await checkPassword(input.password, user.password_hash))) throw new Refusal(403, 'That password is wrong.', { password: 'That password is wrong.' });
      if (input.email === user.email) throw new Refusal(409, 'That is already your email.', { email: 'That is already your email.' });
      if (await store.userByEmail(input.email)) throw new Refusal(409, EMAIL_TAKEN, { email: EMAIL_TAKEN });
      if (!mailer) return moveEmail(user, input.email, false);

      if (!codesPerEmail.allow(input.email)) throw new Refusal(429, 'We’ve sent several codes to that email. Try again in an hour.');
      const [token, code] = [newToken(), newEmailCode()];
      // Tied to this user, so nobody else can use the token, here or to sign up.
      await store.addSignup({ tokenHash: digest(token + user.id), email: input.email, name: user.name, codeHash: digest(token + code), expiresAt: Date.now() + CODE.life });
      await mailCode(input.email, code, 'changeEmail');
      return { verify: { token, email: input.email } };
    }),
    'POST /api/me/email/verify': signedIn(async ({ user, body }) => {
      if (user.google_id) throw new Refusal(403, GOOGLE_EMAIL);
      const { token, code } = parse(BODIES.verify, body);
      const key = digest(token + user.id);
      const change = await store.signup(key);
      if (!change) throw new Refusal(410, 'That code has expired. Please start again.');
      if (!(await store.trySignup(key, CODE.maxTries))) throw new Refusal(429, 'Too many wrong codes. Please start again.');
      if (change.code_hash !== digest(token + code)) throw new Refusal(400, WRONG_CODE, { code: WRONG_CODE });
      if (!(await store.removeSignup(key))) throw new Refusal(410, 'That code has expired. Please start again.');
      return moveEmail(user, change.email, true);
    }),

    'DELETE /api/me': signedIn(async ({ req, res, user, body }) => {
      guard(req, user.id);
      if (!user.password_hash) {
        // Google-only accounts have no password to ask for.
        const input = parse(BODIES.deleteGoogleAccount, body);
        if (input.email !== user.email) throw new Refusal(403, 'That is not this account’s email.', { email: 'That is not this account’s email.' });
      } else if (!(await checkPassword(parse(BODIES.deleteAccount, body).password, user.password_hash))) {
        throw new Refusal(403, 'That password is wrong.', { password: 'That password is wrong.' });
      }
      await store.deleteUser(user.id);
      setCookie(res, cookieName, '', 0);
      return {};
    }),

    // The invite link. Each person who accepts gets their own count. The page checks the link first, so looking at it uses nothing.
    'GET /api/invite': async ({ req }) => ({
      open: opensInvite(new URL(req.url, 'http://localhost').searchParams.get('code')),
      total: INVITE.practices,
      invite: await inviteFor(req),
    }),
    'POST /api/invite': async ({ req, res, body }) => {
      const { code } = parse(BODIES.invite, body);
      const already = await inviteFor(req);
      if (already) return { invite: already };
      if (!invites.allow(clientAddress(req, trustProxy))) throw new Refusal(429, 'This invite was opened many times from here. Please try again in an hour.');
      if (!opensInvite(code)) throw new Refusal(404, 'This invite link isn’t open.');
      const token = newToken();
      const seconds = INVITE.days * 24 * 60 * 60;
      await store.addGuest(digest(token), Date.now() + seconds * 1_000);
      setCookie(res, guestCookie, token, seconds);
      return { invite: { left: INVITE.practices, total: INVITE.practices } };
    },

    // Cases people write themselves. No account is needed, and none is recorded: whoever holds the token can open the case.
    'POST /api/cases/draft': async ({ req, body }) => {
      const input = parse(Description, body);
      if (!drafts.allow(clientAddress(req, trustProxy))) throw new Refusal(429, 'You have drafted a lot of cases this hour. Please try again later.');
      return draftCase(input, createModel(), log);
    },
    'POST /api/cases': async ({ req, body }) => {
      const draft = parse(Approved, body);
      if (!ownCases.allow(clientAddress(req, trustProxy))) throw new Refusal(429, 'You have saved a lot of cases this hour. Please try again later.');
      const token = newToken();
      const expiresAt = Date.now() + OWN_CASE_LIFE;
      for (let tries = 0; tries < 5; tries += 1) {
        const code = String(randomInt(1_000_000)).padStart(6, '0');
        if (await store.addOwnCase(digest(token), code, draft, expiresAt)) return { token, code, expiresAt, draft };
      }
      throw new Error('no free case code');
    },
    'POST /api/cases/open': async ({ body }) => {
      const found = await store.ownCase(digest(parse(BODIES.ownCase, body).token));
      if (!found) throw new Refusal(404, 'That case has expired or was deleted.');
      return found;
    },
    'DELETE /api/cases': async ({ body }) => {
      await store.deleteOwnCase(digest(parse(BODIES.ownCase, body).token));
      return {};
    },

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
      const result = await route({ req, res, body, id });
      if (result.redirect) return res.writeHead(302, { location: result.redirect, 'cache-control': 'no-store' }).end();
      return send(200, result);
    } catch (error) {
      if (error instanceof Refusal) return send(error.status, { error: error.message, fields: error.fields });
      log('api error', error.name);
      if (!res.headersSent && !res.destroyed) send(500, { error: 'Something went wrong on our side. Please try again.' });
    }
  }

  return { handle, userFor, isInvited, inviteFor, countPractice };
}

const publicUser = (user) => ({
  name: user.name,
  username: user.username,
  email: user.email,
  emailVerified: Boolean(user.email_verified),
  google: Boolean(user.google_id),
  hasPassword: Boolean(user.password_hash),
});

/** Only ever send people on to our own dashboard. */
const inside = (path) => (/^\/dashboard(\/[\w/-]*)?$/.test(path) ? path : '/dashboard');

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
