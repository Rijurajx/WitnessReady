// Records every fixed line of the hearings with the acted voices, then checks each recording word by word.
// Needs ffmpeg and a Gemini key. Finished recordings are kept, so it can be stopped and run again.
// Usage: npm run voices              (record what is missing, remove what is no longer used)
//        npm run voices -- --list    (only count)
//        --raw=...                   (also keep each uncut recording in this folder, with the lines it holds)
//        --raw=... --recut           (cut those again, without recording anything new; add --by-words if timing is not enough)
//        --recheck=Mr               (listen again to finished recordings with this in their text)
// To try things out: --model=... --folder=... --actor=man --batch=5
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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
const raw = option('raw');

const lines = new Map();
for (const caseFile of [...CASES, ...OWN_KINDS]) for (const line of await fixedLines(caseFile)) lines.set(recordingName(line.actor, line.text), line);
mkdirSync(folder, { recursive: true });
const missing = [...lines].filter(([name, { actor }]) => (!only || actor === only) && !existsSync(path.join(folder, name)));
const gemini = process.argv.includes('--list') ? null : new GoogleGenAI({ httpOptions: { apiVersion: 'v1beta' } });
console.log(`${lines.size} fixed lines, ${missing.length} to record`);
if (process.argv.includes('--list')) process.exit();

const NUMBERS = { two: 2, three: 3, four: 4, fourth: 4, six: 6, eighth: 8, tenth: 10, first: '1st' };
const plain = (text) =>
  text.toLowerCase().replace(/[’']/g, '').replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/\bmiss\b|\bmissus\b/g, 'ms').replace(/\bmister\b/g, 'mr').replace(/\bokay\b/g, 'ok').replace(/\btwenty[ -](one|first)\b/g, '21').replace(/\btwenty[ -]six(th)?\b/g, '26')
    .match(/[a-z]+|\d+/g)?.map((w) => NUMBERS[w] ?? w).join(' ') ?? '';

/** True if only a sound-alike differs, such as "staff" and "stuff". Numbers and words like "not" or "she" must match exactly. */
function soundsAlike(heard, text) {
  const strict = (t) => (plain(t).match(/\d+|\b(no|not|never|yes|mr|ms|i|you|he|she|we|they|him|her|his|them|\w+nt)\b/g) ?? []).join(' ');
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

// The free tier allows 15 of these a minute, so they start 4.2 seconds apart.
let nextStart = 0;
async function transcribe(file, tries = 3) {
  const wait = Math.max(0, nextStart - Date.now());
  nextStart = Date.now() + wait + 4_200;
  await new Promise((resolve) => setTimeout(resolve, wait));
  try {
    return await listen(file);
  } catch (error) {
    if (tries === 1) throw error;
    await new Promise((resolve) => setTimeout(resolve, 20_000));
    return transcribe(file, tries - 1);
  }
}

async function listen(file) {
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

/**
 * Cuts one long recording into its lines. A pause inside a line can be longer than one between lines,
 * so this picks the pauses that also give each line about the length its text needs.
 */
function cut(pcm, texts) {
  const report = ffmpeg([...RAW, '-af', 'silencedetect=noise=-42dB:d=0.2', '-f', 'null', '-'], pcm).stderr.toString();
  const starts = [...report.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...report.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const total = pcm.length / BYTES;
  const inner = starts.map((start, i) => ({ start, end: ends[i] ?? total })).filter(({ start, end }) => start > 0.2 && end < total - 0.2);
  // Every place a line may begin or end. Speech runs from one pause's end to another's start.
  const gaps = [{ start: 0, end: 0 }, ...inner, { start: total, end: total }];
  const perLetter = (total - inner.reduce((sum, { start, end }) => sum + Math.min(end - start, 1), 0) * 0.7) / texts.join('').length;
  let best = gaps.map((_, i) => (i ? null : { cost: 0, at: [0] }));
  for (const text of texts) {
    best = gaps.map((gap, i) => {
      let winner = null;
      for (let from = 0; from < i; from += 1) {
        if (!best[from]) continue;
        const stretch = Math.log((gap.start - gaps[from].end) / (text.length * perLetter + 0.3));
        const cost = best[from].cost + 4 * stretch ** 2 - Math.min(gap.end - gap.start, 2);
        if (!winner || cost < winner.cost) winner = { cost, at: [...best[from].at, i] };
      }
      return winner;
    });
  }
  const chosen = best.at(-1)?.at;
  if (!chosen) return [];
  const middle = (i) => (gaps[i].start + gaps[i].end) / 2;
  const at = (seconds) => Math.round(seconds * 24_000) * 2;
  return texts.map((_, i) => pcm.subarray(at(middle(chosen[i])), at(middle(chosen[i + 1]))));
}

const TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05';
const LOUDNESS = -18; // the same for every line
function save(pcm, file) {
  const trim = `${TRIM},areverse,${TRIM},areverse,apad=pad_dur=0.15`;
  const report = ffmpeg([...RAW, '-af', `${trim},ebur128`, '-f', 'null', '-'], pcm).stderr.toString();
  const measured = Number(report.match(/Integrated loudness:\s+I:\s+(-?[\d.]+)/)?.[1]);
  const gain = measured > -60 ? LOUDNESS - measured : 0;
  ffmpeg(['-v', 'error', '-y', ...RAW, '-af', `${trim},volume=${gain}dB,alimiter=limit=0.8:level=false`, '-ar', '24000', '-b:a', '56k', file], pcm);
}

const checks = [];
/** Cuts a recording of several lines and keeps each one whose words are right. */
function keep(actor, sound, batch) {
  const parts = cut(sound, batch.map(({ text }) => text));
  checks.push(...batch.map(async ({ name, text }, i) => {
    if (!parts[i] || existsSync(path.join(folder, name)) || !lines.has(name)) return;
    const draft = path.join(tmpdir(), name);
    save(parts[i], draft);
    const heard = await transcribe(draft).catch((error) => `(not checked: ${error.status ?? error.name})`);
    if (plain(heard) === plain(text) || soundsAlike(heard, text)) copyFileSync(draft, path.join(folder, name));
    else console.log(`  rejected, ${actor}\n    wrote: ${text}\n    heard: ${heard.trim()}`);
    rmSync(draft, { force: true });
  }));
}

/** Slower than `keep`: writes down what is said between every two pauses, then finds each missing line by its words. */
async function match(actor, sound, batch) {
  const wanted = batch.filter(({ name }) => lines.has(name) && !existsSync(path.join(folder, name)));
  if (!wanted.length) return;
  const pauses = [...ffmpeg([...RAW, '-af', 'silencedetect=noise=-42dB:d=0.35', '-f', 'null', '-'], sound).stderr.toString().matchAll(/silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)]
    .map((m) => Number(m[1]) - Number(m[2]) / 2);
  const edges = [0, ...pauses.filter((t) => t > 0.3 && t < sound.length / BYTES - 0.3), sound.length / BYTES].map((t) => Math.round(t * 24_000) * 2);
  const said = await Promise.all(edges.slice(1).map(async (end, i) => {
    const draft = path.join(tmpdir(), `piece-${actor}-${edges[i]}.mp3`);
    save(sound.subarray(edges[i], end), draft);
    const heard = await transcribe(draft).catch(() => '(not checked)');
    rmSync(draft, { force: true });
    return heard.trim();
  }));
  const used = new Set();
  await Promise.all(wanted.map(async ({ name, text }) => {
    for (let from = 0; from < said.length; from += 1) {
      for (let to = from + 1; to <= said.length; to += 1) {
        const words = said.slice(from, to).join(' ');
        if (words.length > text.length * 1.3 + 20) break;
        if (used.has(from) || !(plain(words) === plain(text) || soundsAlike(words, text))) continue;
        used.add(from);
        const draft = path.join(tmpdir(), name);
        save(sound.subarray(edges[from], edges[to]), draft);
        const heard = await transcribe(draft).catch(() => '(not checked)');
        const right = plain(heard) === plain(text) || soundsAlike(heard, text);
        if (right) copyFileSync(draft, path.join(folder, name));
        rmSync(draft, { force: true });
        if (right) return;
      }
    }
    console.log(`  not found, ${actor}: ${text}`);
  }));
  if (process.argv.includes('--verbose')) console.log(said.map((t, i) => `    ${(edges[i] / BYTES).toFixed(1)} s ${t}`).join('\n'));
}

/** Records several lines by one actor in a single request. Returns false once the daily limit is reached. */
async function record(actor, batch) {
  let sound;
  try {
    sound = await perform(actor, batch.map(([, { text }]) => text), MODEL);
  } catch (error) {
    console.log(`  ${error.status ?? error.name}: ${String(error.message).slice(0, 200)}`);
    return error.status !== 429;
  }
  console.log(`  ${actor}: ${batch.length} lines, ${Math.round(sound.length / BYTES)} s of audio`);
  if (raw) {
    const file = path.join(raw, `${actor}-${Date.now()}`);
    writeFileSync(`${file}.pcm`, sound);
    writeFileSync(`${file}.json`, JSON.stringify(batch.map(([name, { text }]) => ({ name, text }))));
  }
  keep(actor, sound, batch.map(([name, { text }]) => ({ name, text })));
  return true;
}

// The free tier allows 3 requests a minute and 10 a day, so each one holds many lines.
let limited = false;
if (raw) mkdirSync(raw, { recursive: true });
if (process.argv.includes('--recut')) {
  for (const file of readdirSync(raw).filter((name) => name.endsWith('.pcm'))) {
    const batch = JSON.parse(readFileSync(path.join(raw, file.replace('.pcm', '.json')), 'utf8'));
    const use = process.argv.includes('--by-words') ? match : keep;
    checks.push(use(file.split('-')[0], readFileSync(path.join(raw, file)), batch));
  }
  missing.length = 0; // nothing new is recorded
}
const again = option('recheck'); // listens again to finished recordings whose text matches this, and removes wrong ones
if (again) {
  await Promise.all([...lines].filter(([name, { text }]) => new RegExp(again).test(text) && existsSync(path.join(folder, name))).map(async ([name, { actor, text }]) => {
    const heard = await transcribe(path.join(folder, name));
    if (plain(heard) === plain(text) || soundsAlike(heard, text)) return;
    console.log(`  removed, ${actor}\n    wrote: ${text}\n    heard: ${heard.trim()}`);
    rmSync(path.join(folder, name));
  }));
  missing.length = 0;
}
for (const actor of Object.keys(ACTORS)) {
  const todo = missing.filter(([, line]) => line.actor === actor);
  const size = Math.ceil(todo.length / Math.ceil(todo.length / BATCH)); // even batches
  while (todo.length && !limited) {
    limited = !(await record(actor, todo.splice(0, size)));
    if (!limited) await new Promise((resolve) => setTimeout(resolve, 21_000));
  }
}
while (checks.length) await checks.shift();
for (const name of readdirSync(folder)) if (name.endsWith('.mp3') && !lines.has(name)) rmSync(path.join(folder, name));
const left = [...lines.keys()].filter((name) => !existsSync(path.join(folder, name))).length;
console.log(`${lines.size - left} recorded, ${left} still missing${limited ? '. The daily limit is used up; run this again tomorrow' : ''}`);
