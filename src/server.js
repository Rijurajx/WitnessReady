import http from 'node:http';
import { WebSocketServer } from 'ws';
import { sameOrigin } from './api.js';
import { BrowserPractice } from './browser-practice.js';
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
    if (req.url !== '/api/practice' || !createModel) return refuse('404 Not Found');
    if (!sameOrigin(req)) return refuse('403 Forbidden');
    sockets.handleUpgrade(req, socket, head, (ws) => practice(ws, req));
  });

  function practice(ws, req) {
    ws.on('error', (error) => log('socket error', error.code ?? error.name));
    const send = (message) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(message));
    const turnAway = (reason) => {
      send({ type: 'refused', reason });
      ws.close();
    };
    if (practices.size >= maxPractices) return turnAway('Every practice room is in use. Please try again in a few minutes.');
    if (!starts.allow(clientAddress(req, trustProxy))) return turnAway('You have started a lot of practices this hour. Please take a break and try again later.');

    const user = api?.userFor(req);
    const room = new BrowserPractice({
      send: (message) => {
        send(message);
        if (message.type === 'ended') ws.close();
      },
      model: createModel(),
      save: (summary) => (user ? store.addSession(user.id, summary) : null),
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
      room.close();
      practices.delete(room);
    });
    room.start();
  }

  /** Ends every call and practice, then stops the server. */
  server.shutDown = () => {
    phoneLine?.close();
    for (const ws of sockets.clients) ws.terminate();
    server.closeAllConnections();
    return new Promise((done) => server.close(done));
  };
  return server;
}
