import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { CASES, latenessCase } from '../src/cases/index.js';
import { FOLLOW_UPS, NOTES } from '../src/remarks.js';
import { FOLDER, OWN_KINDS, Recordings, fixedLines, recordingName } from '../src/voices.js';

test('every fixed line has a recording', async () => {
  const missing = [];
  for (const caseFile of [...CASES, ...OWN_KINDS]) {
    for (const { actor, text } of await fixedLines(caseFile)) if (!existsSync(path.join(FOLDER, recordingName(actor, text)))) missing.push(`${actor}: ${text}`);
  }
  assert.deepEqual(missing, [], 'run: npm run voices');
});

test('fixed lines cover the whole hearing', async () => {
  const texts = (await fixedLines(latenessCase)).map(({ text }) => text);
  for (const line of [latenessCase.briefing, latenessCase.referee.retry, ...latenessCase.employer.testimony.map((t) => t.text), ...latenessCase.employer.answers.map((a) => a.text), 'Take your time. I am still here.', ...FOLLOW_UPS.map((f) => f.text), ...NOTES.map((n) => n.text), 'Would you like to try your response to the employer again?']) assert.ok(texts.includes(line), line);
  for (const kind of OWN_KINDS) assert.ok((await fixedLines(kind)).every(({ text }) => !text.includes('~')), 'no line belongs to one person’s case');
});

test('in a self-written case, the browser reads the person’s own words and every witness line', async () => {
  const own = OWN_KINDS[0];
  const recordings = new Recordings();
  assert.equal(recordings.url({ speaker: 'employer', text: 'I do not have an answer to that today.' }, own), null);
  assert.equal(recordings.url({ speaker: 'guide', text: 'Here is the case you approved. May 3.' }, own), null);
  assert.ok((await fixedLines(own)).every(({ actor }) => actor === 'guide' || actor === 'referee'));
});

test('the page can fetch the welcome before a practice starts', async () => {
  const recordings = new Recordings();
  const { made, own } = await recordings.welcome();
  assert.equal(made, (await recordings.forCase(CASES[0]))[0]);
  for (const caseFile of CASES) assert.equal((await recordings.forCase(caseFile))[0], made, 'every made-up case starts the same way');
  for (const kind of OWN_KINDS) assert.equal((await recordings.forCase(kind))[0], own);
  assert.ok(made && own && made !== own);
});
