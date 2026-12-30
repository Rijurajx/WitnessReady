import { once } from 'node:events';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';

/**
 * Stands in for a Turso database: the documented HTTP protocol (Hrana 2 and 3, JSON) over SQLite in memory.
 * Set `mode` to 'down' (errors) or 'stuck' (never answers). The data survives, as it would online.
 */
export async function fakeTurso(t, token = 'test-token') {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = OFF'); // the strictest case: nothing is deleted for us
  const fake = { mode: 'up', requests: 0, db };

  const decode = ({ type, value }) => (type === 'null' ? null : type === 'integer' ? BigInt(value) : value);
  const encode = (v) => (v === null ? { type: 'null' } : typeof v === 'number' || typeof v === 'bigint' ? { type: 'integer', value: String(v) } : { type: 'text', value: v });
  const stored = new Map(); // the client sends long SQL once and refers to it by id
  const execute = ({ sql, sql_id, args = [] }) => {
    const statement = db.prepare(sql ?? stored.get(sql_id));
    const columns = statement.columns().map((c) => c.name);
    const values = args.map(decode);
    if (columns.length) {
      const rows = statement.all(...values).map((row) => columns.map((c) => encode(row[c])));
      return { cols: columns.map((name) => ({ name, decltype: null })), rows, affected_row_count: 0, last_insert_rowid: null };
    }
    const { changes } = statement.run(...values);
    return { cols: [], rows: [], affected_row_count: Number(changes), last_insert_rowid: null };
  };
  const batch = ({ steps }) => {
    const step_results = [];
    const step_errors = [];
    const holds = (c) =>
      !c ? true
      : c.type === 'ok' ? Boolean(step_results[c.step])
      : c.type === 'error' ? Boolean(step_errors[c.step])
      : c.type === 'not' ? !holds(c.cond)
      : c.type === 'and' ? c.conds.every(holds)
      : c.type === 'or' ? c.conds.some(holds)
      : c.type === 'is_autocommit' ? !db.isTransaction
      : assertNever(c);
    steps.forEach(({ condition, stmt }, i) => {
      step_results[i] = step_errors[i] = null;
      if (!holds(condition)) return;
      try {
        step_results[i] = execute(stmt);
      } catch (error) {
        step_errors[i] = { message: error.message, code: 'SQLITE_ERROR' };
      }
    });
    return { step_results, step_errors };
  };
  const answer = (request) => {
    try {
      if (request.type === 'close') return { type: 'ok', response: { type: 'close' } };
      if (request.type === 'store_sql') {
        stored.set(request.sql_id, request.sql);
        return { type: 'ok', response: { type: 'store_sql' } };
      }
      if (request.type === 'close_sql') return { type: 'ok', response: { type: 'close_sql' } };
      if (request.type === 'execute') return { type: 'ok', response: { type: 'execute', result: execute(request.stmt) } };
      if (request.type === 'batch') return { type: 'ok', response: { type: 'batch', result: batch(request.batch) } };
      return assertNever(request);
    } catch (error) {
      return { type: 'error', error: { message: error.message, code: 'SQLITE_ERROR' } };
    }
  };

  const server = http.createServer(async (req, res) => {
    fake.requests += 1;
    if (fake.mode === 'stuck') return;
    if (fake.mode === 'down') return void res.writeHead(503).end('unavailable');
    if (req.headers.authorization !== `Bearer ${token}`) return void res.writeHead(401).end('unauthorized');
    if (req.method === 'GET') return void res.writeHead(req.url === '/v3' || req.url === '/v2' ? 200 : 404).end();
    let body = '';
    for await (const chunk of req) body += chunk;
    const results = JSON.parse(body).requests.map(answer);
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ baton: null, base_url: null, results }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => (server.closeAllConnections(), server.close()));
  fake.config = { url: `http://127.0.0.1:${server.address().port}`, authToken: token };
  return fake;
}

function assertNever(value) {
  throw new Error(`The fake does not know ${JSON.stringify(value).slice(0, 200)}`);
}
