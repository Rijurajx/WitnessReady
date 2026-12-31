import http from 'node:http';
import { WebSocketServer } from 'ws';
import { sameOrigin } from './api.js';
import { BrowserPractice } from './browser-practice.js';
import { caseById, latenessCase } from './cases/index.js';
import { RateLimit, clientAddress } from './limits.js';

const SECURITY_HEADERS = {
  'content-security-policy':
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'microphone=(self), camera=(), geolocation=()',
};

/**
 * One server for everything: the website, its API, browser practice and the phone line.
 * `phoneLine` and `site` are optional, so the site runs before Twilio is set up.
 */
export function createServer({ api, store, createModel, phoneLine, site, trustProxy = false, log = () => {}, maxPractices = 20, practiceLimits }) {
  const practices = new Set();
  const saving = new Set(); // practices that ended but are still being written to the database
  const starts = new RateLimit(20, 60 * 60_000); // per visitor
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

  const server = http.createServer((req, res) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
    const path = req.url.split('?')[0];
    if (path === '/health') return res.end('ok');
    if (path === '/voice' && phoneLine) return phoneLine.handle(req, res);
    if (path.startsWith('/api/') && api) return api.handle(req, res);
    if (site) return site(req, res);
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found. If you expected the website, run: npm run build');
  });

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {});
    const refuse = (status) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
    if (req.url === '/call' && phoneLine) return phoneLine.upgrade(req, socket, head, refuse);
    const { pathname, searchParams } = new URL(req.url, 'http://localhost');
    const caseFile = searchParams.has('case') ? caseById(searchParams.get('case')) : latenessCase;
    if (pathname !== '/api/practice' || !caseFile || !createModel) return refuse('404 Not Found');
    if (!sameOrigin(req)) return refuse('403 Forbidden');
    sockets.handleUpgrade(req, socket, head, (ws) => practice(ws, req, caseFile));
  });

  function finish(room) {
    room.close();
    practices.delete(room);
    saving.add(room.saved);
    room.saved.then(() => saving.delete(room.saved));
  }

  function practice(ws, req, caseFile) {
    ws.on('error', (error) => log('socket error', error.code ?? error.name));
    const send = (message) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(message));
    const turnAway = (reason) => {
      send({ type: 'refused', reason });
      ws.close();
    };
    if (practices.size >= maxPractices) return turnAway('Every practice room is in use. Please try again in a few minutes.');
    if (!starts.allow(clientAddress(req, trustProxy))) return turnAway('You have started a lot of practices this hour. Please take a break and try again later.');

    // Looked up in the background, so a slow or broken database never delays a hearing.
    const user = Promise.resolve(api?.userFor(req)).catch((error) => log('sign-in lookup failed', error.name));
    const room = new BrowserPractice({
      caseFile,
      send: (message) => {
        send(message);
        if (message.type === 'ended') ws.close();
      },
      model: createModel(),
      save: async (summary) => {
        const found = await user;
        return found ? store.addSession(found.id, summary) : null;
      },
      log,
      limits: practiceLimits,
    });
    practices.add(room);
    const messages = new RateLimit(30, 10_000);
    ws.on('message', async (data) => {
      if (!messages.allow('all')) return ws.close();
      try {
        await room.receive(JSON.parse(data));
      } catch (error) {
        log('message failed', error.name);
      }
    });
    ws.on('close', () => {
      finish(room);
    });
    room.start();
  }

  /** Ends every call and practice, saves them, then stops the server. */
  server.shutDown = async () => {
    phoneLine?.close();
    for (const room of [...practices]) finish(room);
    for (const ws of sockets.clients) ws.terminate();
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
    await Promise.all(saving);
  };
  return server;
}
