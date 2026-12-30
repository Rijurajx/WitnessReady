import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createApi } from './api.js';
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

const phoneReady = Boolean(env.TWILIO_AUTH_TOKEN && env.PUBLIC_URL);
const phoneLine = phoneReady
  ? createPhoneLine({ authToken: env.TWILIO_AUTH_TOKEN, publicUrl: env.PUBLIC_URL, createModel, log })
  : null;

const databasePath = path.resolve(root, env.DATABASE_PATH || 'data/witnessready.db');
mkdirSync(path.dirname(databasePath), { recursive: true });
const store = new Store(databasePath);

const trustProxy = env.TRUST_PROXY === '1';
const api = createApi({
  store,
  trustProxy,
  secureCookies: env.NODE_ENV === 'production',
  info: { phoneNumber: phoneReady ? env.TWILIO_PHONE_NUMBER || null : null, ai: !offline },
  log,
});

const site = createSite(path.join(root, 'dist'));
const server = createServer({ api, store, createModel, phoneLine, site, trustProxy, log });
const port = Number(env.PORT) || 3000;
server.listen(port, () => {
  console.log(`WitnessReady is running at http://localhost:${port}`);
  console.log(`  Website: ${site ? 'ready' : 'not built, run npm run build'}`);
  console.log(`  AI: ${offline ? 'built-in rules only' : 'Gemini'}`);
  console.log(`  Phone line: ${phoneReady ? `point your Twilio number at ${new URL('/voice', env.PUBLIC_URL)}` : 'off, needs TWILIO_AUTH_TOKEN and PUBLIC_URL'}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await server.shutDown();
    store.close();
    process.exit(0);
  });
}
