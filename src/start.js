import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApi } from './api.js';
import { buildOwnCase } from './cases/own.js';
import { createGoogle } from './google.js';
import { createMailer } from './mailer.js';
import { GeminiModel, OfflineModel } from './model.js';
import { createPhoneLine } from './phone-line.js';
import { createServer } from './server.js';
import { createSite } from './site.js';
import { Store } from './store.js';

const env = process.env;
const log = (...parts) => console.log(new Date().toISOString(), ...parts);
const root = path.resolve(import.meta.dirname, '..');

const hasKey = Boolean(env.GEMINI_API_KEY || env.GOOGLE_API_KEY);
const offline = process.argv.includes('--offline') || !hasKey;
const createModel = () => (offline ? new OfflineModel() : new GeminiModel());

/** The case someone wrote on the website, by the code they were given. */
async function findCase(code) {
  const found = await store.ownCaseByCode(code);
  return found && buildOwnCase(found.draft);
}

const publicUrl = env.PUBLIC_URL || env.RENDER_EXTERNAL_URL; // Render fills in its own address
const phoneReady = Boolean(env.TWILIO_AUTH_TOKEN && publicUrl);
const phoneLine = phoneReady
  ? createPhoneLine({ authToken: env.TWILIO_AUTH_TOKEN, publicUrl, createModel, findCase, log })
  : null;

const store = openStore();
// Without the database, hearings and phone calls still work. Only accounts and history wait for it.
const accounts = store.ready().then(
  () => (env.TURSO_DATABASE_URL ? 'ready, in Turso' : env.RENDER ? 'TEMPORARY, erased on restart. Set TURSO_DATABASE_URL' : 'ready, in a file on this computer'),
  (error) => `not reachable (${error.code ?? error.name}), will retry`,
);
setInterval(() => store.tidy().catch((error) => log('database check failed', error.code ?? error.name)), 12 * 60 * 60_000).unref();

function openStore() {
  if (env.TURSO_DATABASE_URL) return new Store({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN });
  const file = path.resolve(root, env.DATABASE_PATH || 'data/witnessready.db');
  mkdirSync(path.dirname(file), { recursive: true });
  return new Store({ url: pathToFileURL(file).href });
}

const trustProxy = { 1: 'last', last: 'last', first: 'first' }[env.TRUST_PROXY] ?? false;
const port = Number(env.PORT) || 3000;
const mailer = env.BREVO_API_KEY && env.EMAIL_FROM ? createMailer({ apiKey: env.BREVO_API_KEY, from: env.EMAIL_FROM }) : null;
const google =
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? createGoogle({ clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, publicUrl: publicUrl || `http://localhost:${port}` })
    : null;
const api = createApi({
  store,
  createModel,
  mailer,
  google,
  inviteCode: env.INVITE_CODE?.trim(),
  trustProxy,
  secureCookies: env.NODE_ENV === 'production',
  info: { phoneNumber: phoneReady ? env.TWILIO_PHONE_NUMBER || null : null, ai: !offline, google: Boolean(google) },
  log,
});

const site = createSite(path.join(root, 'dist'));
const server = createServer({ api, store, createModel, phoneLine, site, trustProxy, log });
server.listen(port, async () => {
  console.log(`WitnessReady is running at http://localhost:${port}`);
  console.log(`  Website: ${site ? 'ready' : 'not built, run npm run build'}`);
  console.log(`  AI: ${offline ? 'built-in rules only' : 'Gemini'}`);
  console.log(`  Phone line: ${phoneReady ? `point your Twilio number at ${new URL('/voice', publicUrl)}` : 'off, needs TWILIO_AUTH_TOKEN and PUBLIC_URL'}`);
  console.log(`  Email codes: ${mailer ? 'on' : 'off, needs BREVO_API_KEY and EMAIL_FROM'}`);
  console.log(`  Google sign-in: ${google ? `on, returns to ${google.redirectUri}` : 'off, needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET'}`);
  console.log(`  Invite link: ${env.INVITE_CODE?.trim() ? 'open' : 'closed, needs INVITE_CODE'}`);
  console.log(`  Accounts: ${await accounts}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await server.shutDown();
    store.close();
    process.exit(0);
  });
}
