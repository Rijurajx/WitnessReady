import test from 'node:test';
import assert from 'node:assert/strict';
import { assertEmployerLine, isSafeFeedback, isSafeFollowUp, specifics } from '../src/guards.js';
import { CASES } from '../src/cases/index.js';

test('blocks employer lines without a valid source', () => {
  assert.throws(() => assertEmployerLine({ text: 'You were warned in March.' }));
  assert.throws(() => assertEmployerLine({ text: 'You were warned.', source: 'model' }));
  assert.throws(() => assertEmployerLine(undefined));
});

test('generic challenges may ask but never claim', () => {
  const line = (text) => ({ text, source: 'generic_challenge' });
  assert.doesNotThrow(() => assertEmployerLine(line('Did anyone raise concerns with you?')));
  assert.throws(() => assertEmployerLine(line('You were warned in March.')));
  assert.throws(() => assertEmployerLine(line('You were warned in March. Do you deny it?')));
});

test('every employer line in every case is labeled fictional', () => {
  for (const { employer } of CASES) {
    for (const line of [employer.crossQuestion, ...employer.testimony, ...employer.answers]) {
      assert.equal(assertEmployerLine(line).source, 'fictional_case');
    }
  }
});

test('finds dates and numbers, but not the verb "may"', () => {
  assert.deepEqual([...specifics('You may answer')], []);
  assert.deepEqual([...specifics('On May 3 at 8:50, twice')].sort(), ['2', '3', '8:50', 'may']);
});

test('follow-ups cannot introduce new specifics, statements or legal talk', () => {
  const said = ['I was late on November 14 because the bus broke down.'];
  assert.ok(isSafeFollowUp('What did you do when the bus broke down?', said));
  assert.ok(isSafeFollowUp('What happened on November 14?', said));
  assert.ok(!isSafeFollowUp('What about the warning on October 28?', said));
  assert.ok(!isSafeFollowUp('Were you warned three times?', said));
  assert.ok(!isSafeFollowUp('You were careless. Why?', said));
  assert.ok(!isSafeFollowUp('Tell me more.', said));
  assert.ok(!isSafeFollowUp('Do you think that was misconduct?', said));
  assert.ok(!isSafeFollowUp(undefined, said));
});

test('feedback must quote the caller exactly and avoid advice', () => {
  const said = ["I called the store at 8:50 and I wasn't warned twice."];
  assert.ok(isSafeFeedback({ quote: 'called the store at 8:50', note: 'That was a clear, specific time.' }, said));
  assert.ok(isSafeFeedback({ quote: 'I wasn’t warned', note: 'You answered directly.' }, said));
  assert.ok(!isSafeFeedback({ quote: 'I was never late', note: 'Clear.' }, said));
  assert.ok(!isSafeFeedback({ quote: '', note: 'Clear.' }, said));
  assert.ok(!isSafeFeedback({ quote: 'called the store', note: 'You will probably win.' }, said));
  assert.ok(!isSafeFeedback({ quote: 'called the store', note: 'Say that your manager approved it.' }, said));
  assert.ok(!isSafeFeedback({ quote: 'called the store', note: 'You left out October 28.' }, said));
});
