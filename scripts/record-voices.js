// Records every fixed line of the hearings with the acted voices, then checks each recording word by word.
// Needs ffmpeg and a Gemini key. Finished recordings are kept, so it can be stopped and run again.
// Usage: npm run voices              (record what is missing, remove what is no longer used)
//        npm run voices -- --list    (only count)
// To try things out: --model=... --folder=... --actor=man --batch=5
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { CASES } from '../src/cases/index.js';
import { ACTORS, FOLDER, OWN_KINDS, fixedLines, recordingName } from '../src/voices.js';

/** Asks for raw 24 kHz, 16-bit mono audio of several lines, with long pauses between them. */
async function perform(actor, texts, model = 'gemini-3.8-flash-tts') {
  const { voice, style } = ACTORS[actor];
  const text = texts.join(' <long pause> <long pause> ');
  const stream = await gemini.interactions.create(
    {
      model,
      store: false,
      stream: true,
      input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style }] }] }],
      response_format: { type: 'audio', mime_type: 'audio/l16', sample_rate: 24_000 },
      generation_config: { speech_config: [{ voice }] },
    },
    { signal: AbortSignal.timeout(300_000), maxRetries: 0 },
  );
  const pieces = [];
  for await (const event of stream) if (event.delta?.type === 'audio' && event.delta.data) pieces.push(Buffer.from(event.delta.data, 'base64'));
  return Buffer.concat(pieces);
}

const option = (name) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.split('=')[1];
const BATCH = Number(option('batch')) || 24;
const MODEL = option('model'); // the usual one if not given
const folder = option('folder') ?? FOLDER;
const only = option('actor');

const lines = new Map();
for (const caseFile of [...CASES, ...OWN_KINDS]) for (const line of await fixedLines(caseFile)) lines.set(recordingName(line.actor, line.text), line);
mkdirSync(folder, { recursive: true });
const missing = [...lines].filter(([name, { actor }]) => (!only || actor === only) && !existsSync(path.join(folder, name)));
const gemini = process.argv.includes('--list') ? null : new GoogleGenAI({ httpOptions: { apiVersion: 'v1beta' } });
console.log(`${lines.size} fixed lines, ${missing.length} to record`);
if (process.argv.includes('--list')) process.exit();

const NUMBERS = { two: 2, three: 3, six: 6, first: '1st' };
const plain = (text) =>
  text.toLowerCase().replace(/[’']/g, '').replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/\bmiss\b|\bmissus\b/g, 'ms').replace(/\bmister\b/g, 'mr').replace(/\bokay\b/g, 'ok')
    .match(/[a-z]+|\d+/g)?.map((w) => NUMBERS[w] ?? w).join(' ') ?? '';

/** True if only a sound-alike differs, such as "staff" and "stuff". Numbers and words like "not" must match exactly. */
function soundsAlike(heard, text) {
  const strict = (t) => (plain(t).match(/\d+|\b(no|not|never|\w+nt)\b/g) ?? []).join(' ');
  if (strict(heard) !== strict(text)) return false;
  const [a, b] = [plain(heard).replaceAll(' ', ''), plain(text).replaceAll(' ', '')];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length] <= 2;
}

async function transcribe(file) {
  const reply = await gemini.interactions.create({
    model: 'gemini-3.5-flash-lite',
    store: false,
    input: [{ type: 'user_input', content: [
      { type: 'text', text: 'Write down exactly the words spoken in this recording, on one line. No timestamps, labels or comments.' },
      { type: 'audio', data: readFileSync(file).toString('base64'), mime_type: 'audio/mp3' },
    ] }],
  });
  return reply.output_text.replace(/\[[^\]]*\]/g, '');
}

const ffmpeg = (args, input) => spawnSync('ffmpeg', ['-hide_banner', ...args], { input, maxBuffer: 1e9 });
const RAW = ['-f', 's16le', '-ar', '24000', '-ac', '1', '-i', '-'];
const BYTES = 48_000; // per second

/** Cuts one long recording into `count` lines at its longest pauses. */
function cut(pcm, count) {
  const report = ffmpeg([...RAW, '-af', 'silencedetect=noise=-42dB:d=0.3', '-f', 'null', '-'], pcm).stderr.toString();
  const starts = [...report.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...report.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const total = pcm.length / BYTES;
  const gaps = starts.map((start, i) => ({ start, end: ends[i] ?? total })).filter(({ start, end }) => start > 0.2 && end < total - 0.2);
  const cuts = gaps.sort((a, b) => b.end - b.start - (a.end - a.start)).slice(0, count - 1).map(({ start, end }) => (start + end) / 2).sort((a, b) => a - b);
  const at = (seconds) => Math.round(seconds * 24_000) * 2;
  return [0, ...cuts].map((from, i) => pcm.subarray(at(from), at(cuts[i] ?? total)));
}

const TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05';
const save = (pcm, file) => ffmpeg(['-v', 'error', '-y', ...RAW, '-af', `${TRIM},areverse,${TRIM},areverse,apad=pad_dur=0.15,loudnorm=I=-18:TP=-2`, '-ar', '24000', '-b:a', '56k', file], pcm);

/** Records several lines by one actor in a single request. Returns false once the daily limit is reached. */
async function record(actor, batch) {
  let sound;
  try {
    sound = await perform(actor, batch.map(([, { text }]) => text), MODEL);
  } catch (error) {
    console.log(`  ${error.status ?? error.name}: ${String(error.message).slice(0, 200)}`);
    return error.status !== 429;
  }
  const parts = cut(sound, batch.length);
  await Promise.all(batch.map(async ([name, { text }], i) => {
    if (!parts[i]) return;
    const draft = path.join(tmpdir(), name);
    save(parts[i], draft);
    const heard = await transcribe(draft).catch((error) => `(not checked: ${error.status ?? error.name})`);
    if (plain(heard) === plain(text) || soundsAlike(heard, text)) copyFileSync(draft, path.join(folder, name));
    else console.log(`  rejected, ${actor}\n    wrote: ${text}\n    heard: ${heard.trim()}`);
    rmSync(draft, { force: true });
  }));
  return true;
}

// The free tier allows 3 requests a minute and 10 a day, so each one holds many lines.
let limited = false;
for (const actor of Object.keys(ACTORS)) {
  const todo = missing.filter(([, line]) => line.actor === actor);
  while (todo.length && !limited) {
    limited = !(await record(actor, todo.splice(0, BATCH)));
    if (!limited) await new Promise((resolve) => setTimeout(resolve, 21_000));
  }
}
for (const name of readdirSync(folder)) if (name.endsWith('.mp3') && !lines.has(name)) rmSync(path.join(folder, name));
const left = [...lines.keys()].filter((name) => !existsSync(path.join(folder, name))).length;
console.log(`${lines.size - left} recorded, ${left} still missing${limited ? '. The daily limit is used up; run this again tomorrow' : ''}`);
