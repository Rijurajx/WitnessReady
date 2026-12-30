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
  'CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id, started_at DESC)',
  'CREATE INDEX IF NOT EXISTS logins_by_user ON logins(user_id)',
];

/**
 * Accounts and practice history, in SQLite: a local file, or a Turso database online.
 * History holds times and counts only. There is deliberately no column for anything a caller said.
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
    this.#ready ??= this.#db.batch(TABLES, 'write').catch((error) => {
      this.#ready = null;
      throw error;
    });
    return this.#ready;
  }

  /** A tiny query. Turso archives free databases that nobody uses for 10 days. */
  async touch() {
    await this.#run('SELECT 1');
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

  /** Returns the new user's id, or null if the email is taken. */
  async addUser({ email, name, passwordHash, recoveryHash }) {
    const id = randomUUID();
    const { rowsAffected } = await this.#run(
      'INSERT INTO users VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING',
      id, email, name, passwordHash, recoveryHash, Date.now(),
    );
    return rowsAffected ? id : null;
  }
  userByEmail(email) {
    return this.#first('SELECT * FROM users WHERE email = ?', email);
  }
  userByLogin(tokenHash) {
    return this.#first(
      'SELECT users.* FROM logins JOIN users ON users.id = logins.user_id WHERE token_hash = ? AND expires_at > ?',
      tokenHash, Date.now(),
    );
  }
  async rename(userId, name) {
    await this.#run('UPDATE users SET name = ? WHERE id = ?', name, userId);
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
  async addSession(userId, { startedAt, durationMs, completed, interruptions, retried, stages }) {
    const id = randomUUID();
    const { rowsAffected } = await this.#run(
      'INSERT INTO sessions SELECT ?, id, ?, ?, ?, ?, ?, ? FROM users WHERE id = ?',
      id, startedAt, durationMs, Number(completed), interruptions, Number(retried), JSON.stringify(stages), userId,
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

const toSession = (row) => ({
  id: row.id,
  startedAt: row.started_at,
  durationMs: row.duration_ms,
  completed: Boolean(row.completed),
  interruptions: row.interruptions,
  retried: Boolean(row.retried),
  stages: JSON.parse(row.stages),
});
