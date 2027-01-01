import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafeFeedback, isSafeFollowUp } from '../src/guards.js';
import { OfflineModel } from '../src/model.js';
import { FOLLOW_UPS, NOTES, clearGuess, followUpsFor, remarkFor } from '../src/remarks.js';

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

test('a clear guess is a date, time or amount with doubt next to it', () => {
  const guesses = {
    'My bus broke down and I think I got in around 9:25.': 'I think I got in around 9:25',
    'It was maybe September 10 when I asked him.': 'maybe September 10',
    'I was off on August 4, I think.': 'I was off on August 4, I think',
    'I guess I called two or three times.': 'I guess I called two or three times',
    'um so i think it was like in may 3 or something': 'i think it was like in may 3',
    'They probably warned me twice.': 'probably warned me twice',
    'It was fifteen minutes I think but she was mad.': 'It was fifteen minutes I think',
  };
  for (const [said, quote] of Object.entries(guesses)) assert.equal(clearGuess(said), quote, said);
  const fine = [
    'I got in at 9:25.', 'I got in around 9:25.', 'I think that was unfair.', 'I do not remember the date.', 'I think she was wrong because on October 28 we only talked.',
    'On May 3 I think they treated me badly.', 'Maybe she was angry.', 'Do you think 9:25 is late?', "I'm not sure. I called at 8:50.", 'I think I did my best. I worked there two years.', '',
  ];
  for (const said of fine) assert.equal(clearGuess(said), null, said);
});

test('a guess is never praised as specific', () => {
  const said = ['It was maybe September 10 when I asked him. He said no on September 12.'];
  assert.equal(remarkFor({ quote: 'It was maybe September 10', note_id: 'N_DATE' }, said), null);
  assert.equal(remarkFor({ quote: 'September 10 when I asked him', note_id: 'N_DATE' }, said), null);
  assert.ok(remarkFor({ quote: 'He said no on September 12', note_id: 'N_DATE' }, said));
});
