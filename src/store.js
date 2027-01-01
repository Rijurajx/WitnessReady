import { randomUUID } from 'node:crypto';
import { createClient } from '@libsql/client';

const TABLES = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    recovery_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS logins (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    started_at INTEGER NOT NULL,
    duration_ms INTEGER NOT NULL,
    completed INTEGER NOT NULL,
    interruptions INTEGER NOT NULL,
    retried INTEGER NOT NULL,
    stages TEXT NOT NULL
  ) STRICT`,
  // Sign-ups waiting for an emailed code, or for a username after Google. They become users only when finished.
  `CREATE TABLE IF NOT EXISTS signups (
    token_hash TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    username TEXT,
    name TEXT NOT NULL,
    password_hash TEXT,
    google_id TEXT,
    code_hash TEXT,
    tries INTEGER NOT NULL DEFAULT 0,
    sends INTEGER NOT NULL DEFAULT 1,
    sent_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  ) STRICT`,
  // Cases people wrote themselves. Nothing links them to an account, and they expire within days.
  `CREATE TABLE IF NOT EXISTS own_cases (
    token_hash TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    body TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  ) STRICT`,
  // People who opened the invite link: a random number and a count, nothing about who they are.
  `CREATE TABLE IF NOT EXISTS guests (
    token_hash TEXT PRIMARY KEY,
    used INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL
  ) STRICT`,
  'CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id, started_at DESC)',
  'CREATE INDEX IF NOT EXISTS logins_by_user ON logins(user_id)',
];

// Columns added since the first version. Each step runs if its probe finds a column missing.
const ADDED = [
  // The first accounts have no username and an unchecked email.
  ['SELECT username, google_id, email_verified FROM users LIMIT 0', [
    'ALTER TABLE users ADD COLUMN username TEXT',
    'ALTER TABLE users ADD COLUMN google_id TEXT',
    'ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0',
    'CREATE UNIQUE INDEX users_by_username ON users(username)',
    'CREATE UNIQUE INDEX users_by_google ON users(google_id)',
  ]],
  // The first practices were all the lateness case.
  ['SELECT case_id FROM sessions LIMIT 0', ["ALTER TABLE sessions ADD COLUMN case_id TEXT NOT NULL DEFAULT 'lakeside-lateness'"]],
];

/**
 * Accounts and practice history, in SQLite: a local file, or a Turso database online.
 * History holds times and counts only. There is deliberately no column for anything a caller said.
 * The one place that holds someone's words is `own_cases`: a case they wrote, approved and chose to save for a short time.
 */
export class Store {
  #db;
  #ready = null;

  /** `url` is `file:...`, `:memory:`, or `libsql://...` with an `authToken`. */
  constructor({ url = ':memory:', authToken, timeoutMs = 8_000 } = {}) {
    this.#db = createClient({
      url,
      authToken,
      fetch: (request) => fetch(request, { signal: AbortSignal.timeout(timeoutMs) }),
    });
  }

  /** Creates the tables once. If the database can’t be reached, the next request tries again. */
  ready() {
    this.#ready ??= this.#prepare().catch((error) => {
      this.#ready = null;
      throw error;
    });
    return this.#ready;
  }

  async #prepare() {
    await this.#db.batch(TABLES, 'write');
    for (const [probe, statements] of ADDED) {
      try {
        await this.#db.execute(probe);
      } catch (error) {
        if (!/no such column/i.test(error.message)) throw error;
        await this.#db.batch(statements, 'write');
      }
    }
  }

  /** Deletes expired cases and invites. Running it regularly also stops Turso from archiving the database after 10 quiet days. */
  async tidy() {
    const now = Date.now();
    await this.#together(['DELETE FROM own_cases WHERE expires_at <= ?', now], ['DELETE FROM guests WHERE expires_at <= ?', now]);
  }

  /** Saves a written case. Returns false if the code is taken. */
  async addOwnCase(tokenHash, code, body, expiresAt) {
    await this.tidy();
    const { rowsAffected } = await this.#run('INSERT INTO own_cases VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING', tokenHash, code, JSON.stringify(body), expiresAt);
    return rowsAffected > 0;
  }
  async ownCase(tokenHash) {
    return toOwnCase(await this.#first('SELECT * FROM own_cases WHERE token_hash = ? AND expires_at > ?', tokenHash, Date.now()));
  }
  async ownCaseByCode(code) {
    return toOwnCase(await this.#first('SELECT * FROM own_cases WHERE code = ? AND expires_at > ?', code, Date.now()));
  }
  async deleteOwnCase(tokenHash) {
    await this.#run('DELETE FROM own_cases WHERE token_hash = ?', tokenHash);
  }

  async addGuest(tokenHash, expiresAt) {
    await this.#run('INSERT INTO guests (token_hash, expires_at) VALUES (?, ?)', tokenHash, expiresAt);
  }
  /** How many practices an invited person has used, or null if they are not one. */
  async guestUsed(tokenHash) {
    return (await this.#first('SELECT used FROM guests WHERE token_hash = ? AND expires_at > ?', tokenHash, Date.now()))?.used ?? null;
  }
  async countGuest(tokenHash) {
    await this.#run('UPDATE guests SET used = used + 1 WHERE token_hash = ?', tokenHash);
  }

  async #run(sql, ...args) {
    await this.ready();
    return this.#db.execute({ sql, args });
  }
  async #first(sql, ...args) {
    return (await this.#run(sql, ...args)).rows[0] ?? null;
  }
  /** Runs several statements. Either all of them happen or none do. */
  async #together(...statements) {
    await this.ready();
    return this.#db.batch(statements.map(([sql, ...args]) => ({ sql, args })), 'write');
  }

  /** Returns the new user's id, or null if the email, username or Google account is taken. No password hash means Google only. */
  async addUser({ email, username = null, name, passwordHash = '', recoveryHash, googleId = null, emailVerified = false }) {
    const id = randomUUID();
    const { rowsAffected } = await this.#run(
      `INSERT INTO users (id, email, username, name, password_hash, recovery_hash, google_id, email_verified, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
      id, email, username, name, passwordHash, recoveryHash, googleId, Number(emailVerified), Date.now(),
    );
    return rowsAffected ? id : null;
  }
  userByEmail(email) {
    return this.#first('SELECT * FROM users WHERE email = ?', email);
  }
  userByUsername(username) {
    return this.#first('SELECT * FROM users WHERE username = ?', username);
  }
  userByGoogle(googleId) {
    return this.#first('SELECT * FROM users WHERE google_id = ?', googleId);
  }
  userByLogin(tokenHash) {
    return this.#first(
      'SELECT users.* FROM logins JOIN users ON users.id = logins.user_id WHERE token_hash = ? AND expires_at > ?',
      tokenHash, Date.now(),
    );
  }
  /** False if the username belongs to someone else. */
  async rename(userId, { name, username }) {
    const { rowsAffected } = await this.#run(
      'UPDATE users SET name = ?, username = ? WHERE id = ? AND NOT EXISTS (SELECT 1 FROM users WHERE username = ? AND id <> ?)',
      name, username, userId, username, userId,
    );
    return rowsAffected > 0;
  }
  /** False if the email belongs to someone else. */
  async changeEmail(userId, email, verified) {
    const { rowsAffected } = await this.#run(
      'UPDATE users SET email = ?, email_verified = ? WHERE id = ? AND NOT EXISTS (SELECT 1 FROM users WHERE email = ? AND id <> ?)',
      email, Number(verified), userId, email, userId,
    );
    return rowsAffected > 0;
  }
  /** Adds Google sign-in to an account whose email was already checked. */
  async linkGoogle(userId, googleId) {
    await this.#run('UPDATE users SET google_id = ? WHERE id = ?', googleId, userId);
  }
  /**
   * Gives an account with an unchecked email to the person Google says owns it.
   * Whoever made it might be someone else, so the old password, recovery code and logins stop working.
   */
  async claimWithGoogle(userId, googleId, recoveryHash) {
    await this.#together(
      ["UPDATE users SET google_id = ?, email_verified = 1, password_hash = '', recovery_hash = ? WHERE id = ?", googleId, recoveryHash, userId],
      ['DELETE FROM logins WHERE user_id = ?', userId],
    );
  }

  async addSignup({ tokenHash, email, username = null, name, passwordHash = null, googleId = null, codeHash = null, expiresAt }) {
    const now = Date.now();
    await this.#together(
      ['DELETE FROM signups WHERE expires_at <= ?', now],
      [
        `INSERT INTO signups (token_hash, email, username, name, password_hash, google_id, code_hash, sent_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        tokenHash, email, username, name, passwordHash, googleId, codeHash, now, expiresAt,
      ],
    );
  }
  signup(tokenHash) {
    return this.#first('SELECT * FROM signups WHERE token_hash = ? AND expires_at > ?', tokenHash, Date.now());
  }
  /** Counts one guess at the emailed code. False once there are no guesses left. */
  async trySignup(tokenHash, maxTries) {
    const { rowsAffected } = await this.#run(
      'UPDATE signups SET tries = tries + 1 WHERE token_hash = ? AND expires_at > ? AND tries < ?',
      tokenHash, Date.now(), maxTries,
    );
    return rowsAffected > 0;
  }
  /** Swaps in a new code. False if one was sent moments ago or too many were sent. */
  async renewSignup(tokenHash, { codeHash, expiresAt, maxSends, waitMs }) {
    const now = Date.now();
    const { rowsAffected } = await this.#run(
      'UPDATE signups SET code_hash = ?, expires_at = ?, sent_at = ?, tries = 0, sends = sends + 1 WHERE token_hash = ? AND expires_at > ? AND sends < ? AND sent_at <= ?',
      codeHash, expiresAt, now, tokenHash, now, maxSends, now - waitMs,
    );
    return rowsAffected > 0;
  }
  /** True for exactly one caller, so a sign-up can only be finished once. */
  async removeSignup(tokenHash) {
    return (await this.#run('DELETE FROM signups WHERE token_hash = ?', tokenHash)).rowsAffected > 0;
  }
  /** Changes the password and signs out every device. */
  async setPassword(userId, passwordHash) {
    await this.#together(
      ['UPDATE users SET password_hash = ? WHERE id = ?', passwordHash, userId],
      ['DELETE FROM logins WHERE user_id = ?', userId],
    );
  }
  /** Uses up a recovery code: new password, new code, every device signed out. False if the code is wrong or already used. */
  async resetPassword(userId, { oldRecoveryHash, recoveryHash, passwordHash }) {
    const [, { rowsAffected }] = await this.#together(
      ['DELETE FROM logins WHERE user_id = (SELECT id FROM users WHERE id = ? AND recovery_hash = ?)', userId, oldRecoveryHash],
      ['UPDATE users SET password_hash = ?, recovery_hash = ? WHERE id = ? AND recovery_hash = ?', passwordHash, recoveryHash, userId, oldRecoveryHash],
    );
    return rowsAffected > 0;
  }
  async deleteUser(userId) {
    // Spelled out, so it doesn’t depend on the database enforcing ON DELETE CASCADE.
    await this.#together(
      ['DELETE FROM sessions WHERE user_id = ?', userId],
      ['DELETE FROM logins WHERE user_id = ?', userId],
      ['DELETE FROM users WHERE id = ?', userId],
    );
  }

  async addLogin(userId, tokenHash, expiresAt) {
    await this.#together(
      ['DELETE FROM logins WHERE expires_at <= ?', Date.now()],
      ['INSERT INTO logins VALUES (?, ?, ?)', tokenHash, userId, expiresAt],
    );
  }
  async removeLogin(tokenHash) {
    await this.#run('DELETE FROM logins WHERE token_hash = ?', tokenHash);
  }

  /** Returns the practice's id, or null if the account was deleted during it. */
  async addSession(userId, { caseId, startedAt, durationMs, completed, interruptions, retried, stages }) {
    const id = randomUUID();
    const { rowsAffected } = await this.#run(
      `INSERT INTO sessions (id, user_id, case_id, started_at, duration_ms, completed, interruptions, retried, stages)
       SELECT ?, id, ?, ?, ?, ?, ?, ?, ? FROM users WHERE id = ?`,
      id, caseId, startedAt, durationMs, Number(completed), interruptions, Number(retried), JSON.stringify(stages), userId,
    );
    return rowsAffected ? id : null;
  }
  async sessions(userId) {
    const { rows } = await this.#run('SELECT * FROM sessions WHERE user_id = ? ORDER BY started_at DESC LIMIT 200', userId);
    return rows.map(toSession);
  }
  async session(userId, id) {
    const row = await this.#first('SELECT * FROM sessions WHERE user_id = ? AND id = ?', userId, id);
    return row && toSession(row);
  }
  async deleteSession(userId, id) {
    return (await this.#run('DELETE FROM sessions WHERE user_id = ? AND id = ?', userId, id)).rowsAffected > 0;
  }

  close() {
    this.#db.close();
  }
}

const toOwnCase = (row) => row && { code: row.code, expiresAt: row.expires_at, draft: JSON.parse(row.body) };

const toSession = (row) => ({
  id: row.id,
  caseId: row.case_id,
  startedAt: row.started_at,
  durationMs: row.duration_ms,
  completed: Boolean(row.completed),
  interruptions: row.interruptions,
  retried: Boolean(row.retried),
  // This part had another name when every case was about warnings.
  stages: JSON.parse(row.stages).map((s) => (s.stage === 'warnings' ? { ...s, stage: 'key_question' } : s)),
});
