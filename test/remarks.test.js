import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafeFeedback, isSafeFollowUp } from '../src/guards.js';
import { OfflineModel } from '../src/model.js';
import { FOLLOW_UPS, NOTES, followUpsFor, remarkFor } from '../src/remarks.js';

test('every written remark is neutral and adds no facts', () => {
  for (const { text } of FOLLOW_UPS) assert.ok(isSafeFollowUp(text, []), text);
  for (const { text } of NOTES) assert.ok(isSafeFeedback({ quote: 'x', note: text }, ['x']), text);
  const all = [...FOLLOW_UPS, ...NOTES];
  assert.equal(new Set(all.map(({ id }) => id)).size, all.length);
  assert.equal(new Set(all.map(({ text }) => text)).size, all.length);
});

test('follow-ups never assume something the caller did not say', () => {
  const ids = (text) => followUpsFor(text).map(({ id }) => id);
  assert.ok(ids('').length > 0);
  const fired = ids('I was fired on November 14.');
  assert.ok(fired.includes('F_REASON') && !fired.includes('F_DECIDE') && !fired.includes('F_WHEN') && !fired.includes('F_CONTACT'));
  const quit = ids('I quit because of the dust.');
  assert.ok(quit.includes('F_DECIDE') && quit.includes('F_WHEN') && !quit.includes('F_WHO_FIRED'));
  assert.ok(ids('I called the store first.').includes('F_CONTACT'));
  assert.ok(!ids('Nobody told me anything.').includes('F_YOU_SAID'));
});

test('feedback has to match the caller’s words', () => {
  const said = ['I think it was Tuesday.', 'She never told me about it.'];
  assert.ok(remarkFor({ quote: 'I think it was', note_id: 'N_GUESS' }, said));
  assert.equal(remarkFor({ quote: 'She never told me', note_id: 'N_HEARD' }, said), null);
  assert.equal(remarkFor({ quote: 'I was not there', note_id: 'N_VAGUE' }, said), null);
  assert.equal(remarkFor({ quote: 'It was', note_id: 'N_DIFFERENT' }, ['It was late.']), null, 'one statement cannot conflict with itself');
  assert.equal(remarkFor({ note_id: 'N_VAGUE' }, said), null);
});

test('the built-in rules pick sensible remarks', async () => {
  const model = new OfflineModel();
  const ask = async (text) => model.followUp({ options: followUpsFor(text) });
  assert.equal(await ask('Maybe they were angry.'), 'F_UNSURE');
  assert.equal(await ask('She told me to go home on May 3.'), 'F_WORDS');
  assert.equal(await ask('My bus broke down.'), 'F_WHEN');
  assert.equal(await ask('My bus broke down on May 3.'), 'F_ORDER');
  const [first] = await model.feedback({ statements: [{ topic: 'account', text: 'It just ended one day.' }] });
  assert.equal(first.note_id, 'N_NO_DATE');
});
