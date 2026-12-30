import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

/**
 * Accounts and practice history, in one SQLite file.
 * History holds times and counts only. There is deliberately no column for anything a caller said.
 */
export class Store {
  #db;

  constructor(path = ':memory:') {
    this.#db = new DatabaseSync(path);
    this.#db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        recovery_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS logins (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        started_at INTEGER NOT NULL,
        duration_ms INTEGER NOT NULL,
        completed INTEGER NOT NULL,
        interruptions INTEGER NOT NULL,
        retried INTEGER NOT NULL,
        stages TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id, started_at DESC);
      CREATE INDEX IF NOT EXISTS logins_by_user ON logins(user_id);
    `);
  }

  /** Returns the new user's id, or null if the email is taken. */
  addUser({ email, name, passwordHash, recoveryHash }) {
    const id = randomUUID();
    const { changes } = this.#db
      .prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING')
      .run(id, email, name, passwordHash, recoveryHash, Date.now());
    return changes ? id : null;
  }
  userByEmail(email) {
    return this.#db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  }
  userByLogin(tokenHash) {
    return this.#db
      .prepare('SELECT users.* FROM logins JOIN users ON users.id = logins.user_id WHERE token_hash = ? AND expires_at > ?')
      .get(tokenHash, Date.now());
  }
  rename(userId, name) {
    this.#db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, userId);
  }
  setPassword(userId, passwordHash) {
    this.#db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, userId);
  }
  /** Swaps the recovery code. False if `oldHash` was already used. */
  replaceRecovery(userId, oldHash, newHash) {
    return this.#db.prepare('UPDATE users SET recovery_hash = ? WHERE id = ? AND recovery_hash = ?').run(newHash, userId, oldHash).changes > 0;
  }
  deleteUser(userId) {
    this.#db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  }

  addLogin(userId, tokenHash, expiresAt) {
    this.#db.prepare('DELETE FROM logins WHERE expires_at <= ?').run(Date.now());
    this.#db.prepare('INSERT INTO logins VALUES (?, ?, ?)').run(tokenHash, userId, expiresAt);
  }
  removeLogin(tokenHash) {
    this.#db.prepare('DELETE FROM logins WHERE token_hash = ?').run(tokenHash);
  }
  removeLogins(userId) {
    this.#db.prepare('DELETE FROM logins WHERE user_id = ?').run(userId);
  }

  addSession(userId, { startedAt, durationMs, completed, interruptions, retried, stages }) {
    // The account may have been deleted during the practice.
    if (!this.#db.prepare('SELECT 1 FROM users WHERE id = ?').get(userId)) return null;
    const id = randomUUID();
    this.#db
      .prepare('INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, userId, startedAt, durationMs, Number(completed), interruptions, Number(retried), JSON.stringify(stages));
    return id;
  }
  sessions(userId) {
    return this.#db.prepare('SELECT * FROM sessions WHERE user_id = ? ORDER BY started_at DESC LIMIT 200').all(userId).map(toSession);
  }
  session(userId, id) {
    const row = this.#db.prepare('SELECT * FROM sessions WHERE user_id = ? AND id = ?').get(userId, id);
    return row ? toSession(row) : null;
  }
  deleteSession(userId, id) {
    return this.#db.prepare('DELETE FROM sessions WHERE user_id = ? AND id = ?').run(userId, id).changes > 0;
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
