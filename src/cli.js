import { createInterface } from 'node:readline';
import { latenessCase } from './case.js';
import { Hearing } from './hearing.js';
import { GeminiModel, OfflineModel } from './model.js';

const offline = process.argv.includes('--offline');
const debug = process.argv.includes('--debug');

if (!offline && !process.env.GEMINI_API_KEY && !process.env.GOOGLE_API_KEY) {
  console.error('No Gemini API key found. Add GEMINI_API_KEY to .env, or run: npm run demo:offline');
  process.exit(1);
}

const LABELS = {
  guide: '\x1b[36mGUIDE\x1b[0m',
  referee: '\x1b[33mREFEREE\x1b[0m',
  employer: '\x1b[31mMS. CARTER\x1b[0m',
};
const print = (lines) => lines.forEach((l) => console.log(`\n${LABELS[l.speaker]}  ${l.text}`));

const model = offline ? new OfflineModel() : new GeminiModel();
model.warmUp();
const hearing = new Hearing({
  caseFile: latenessCase,
  model,
  onFallback: (what, error) => {
    const reason = debug ? error.stack : error.message.split('\n')[0].slice(0, 160);
    console.error(`\x1b[2m[using the built-in ${what}: ${reason}]\x1b[0m`);
  },
});

console.log(
  offline
    ? 'OFFLINE DEMO: simple built-in rules, no AI.'
    : 'Text demo using Gemini. Your answers are sent to the Gemini API.',
);
console.log('Type what you would say. While Ms. Carter testifies, press Enter to stay quiet.');
print(hearing.start());

const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: '\nYOU  ' });
let closed = false;
rl.on('close', () => (closed = true));
rl.prompt();
for await (const text of rl) {
  const began = performance.now();
  print(await hearing.hear(text));
  if (debug) console.error(`\x1b[2m[${Math.round(performance.now() - began)} ms]\x1b[0m`);
  if (hearing.done) break;
  if (!closed) rl.prompt();
}
rl.close();
