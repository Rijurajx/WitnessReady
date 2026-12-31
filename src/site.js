import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};
const COMPRESS = new Set(['.html', '.js', '.css', '.svg', '.txt']);

/** Serves the built website from memory. Only files that existed at startup can ever be sent. */
export function createSite(folder) {
  const files = new Map();
  let names = [];
  try {
    names = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  } catch {
    return null; // not built yet
  }
  for (const entry of names) {
    const full = path.join(entry.parentPath, entry.name);
    const type = TYPES[path.extname(entry.name)];
    if (!type) continue;
    const body = readFileSync(full);
    files.set(`/${path.relative(folder, full).split(path.sep).join('/')}`, {
      body,
      type,
      gzip: COMPRESS.has(path.extname(entry.name)) ? gzipSync(body) : null,
    });
  }
  const home = files.get('/index.html');
  if (!home) return null;

  return function handle(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
    const { pathname } = new URL(req.url, 'http://localhost');
    let file = files.get(pathname);
    if (!file && path.extname(pathname)) return res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
    file ??= home; // the page's own router takes over
    const zipped = file.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const body = zipped ? file.gzip : file.body;
    res.writeHead(200, {
      'content-type': file.type,
      'content-length': body.length,
      'cache-control': /^\/(assets|voices)\//.test(pathname) ? 'public, max-age=31536000, immutable' : 'no-cache',
      vary: 'accept-encoding',
      ...(zipped && { 'content-encoding': 'gzip' }),
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  };
}
