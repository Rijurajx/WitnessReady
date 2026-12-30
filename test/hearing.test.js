import test from 'node:test';
import assert from 'node:assert/strict';
import { latenessCase } from '../src/case.js';
import { Hearing } from '../src/hearing.js';
import { OfflineModel } from '../src/model.js';

const ACCOUNT = 'I was fired on November 14 because my bus broke down and I got in at 9:25.';
const TO_RESPONSE = ['yes', 'ready', 'I do', ACCOUNT, 'I called the store at 8:50.', 'One written warning, on October 6.', ''];
const TO_QUESTION = [...TO_RESPONSE, 'We talked on October 28, but only about the holiday schedule.'];

function setup(overrides = {}) {
  const fallbacks = [];
  const model = Object.assign(new OfflineModel(), overrides);
  const hearing = new Hearing({ caseFile: latenessCase, model, onFallback: (what) => fallbacks.push(what) });
  hearing.start();
  return { hearing, fallbacks };
}
async function play(hearing, inputs) {
  let lines = [];
  for (const input of inputs) lines = await hearing.hear(input);
  return lines;
}
const textOf = (lines) => lines.map((l) => l.text).join('\n');

test('plays a full hearing, then clears the transcript', async () => {
  const { hearing, fallbacks } = setup();
  const feedback = await play(hearing, [...TO_QUESTION, 'Did you write down the October 28 warning?']);
  assert.match(textOf(feedback), /I did not write it down/);
  assert.match(textOf(feedback), /You said: "/);
  assert.equal(hearing.stage, 'retry');
  const end = await play(hearing, ['yes', 'I only got one warning, on October 6.']);
  assert.match(textOf(end), /Goodbye/);
  assert.ok(hearing.done);
  assert.deepEqual(hearing.statements, []);
  assert.deepEqual(await hearing.hear('hello'), []);
  assert.deepEqual(fallbacks, []);
});

test('needs clear consent and a clear oath', async () => {
  const { hearing } = setup();
  await hearing.hear('what is this');
  assert.equal(hearing.stage, 'consent');
  await play(hearing, ['yes', 'ready', "I'm not sure"]);
  assert.equal(hearing.stage, 'oath');
  await hearing.hear('yes I do');
  assert.equal(hearing.stage, 'account');
});

test('saying no at the start ends the session', async () => {
  const { hearing } = setup();
  await hearing.hear('no thanks');
  assert.ok(hearing.done);
});

test('stop works at every stage and clears the transcript', async () => {
  const inputs = [...TO_QUESTION, 'no'];
  for (let n = 0; n <= inputs.length; n++) {
    const { hearing } = setup();
    await play(hearing, inputs.slice(0, n));
    await hearing.hear('stop');
    assert.ok(hearing.done, `after ${n} turns`);
    assert.deepEqual(hearing.statements, []);
  }
});

test('repeat replays the last lines without moving on', async () => {
  const { hearing } = setup();
  const first = await hearing.hear('yes');
  assert.deepEqual(await hearing.hear('repeat that'), first);
  assert.equal(hearing.stage, 'briefing');
});

test('silence is a prompt, except while the employer testifies', async () => {
  const { hearing } = setup();
  await play(hearing, ['yes', 'ready', 'I do']);
  assert.match(textOf(await hearing.hear('')), /Take your time/);
  assert.equal(hearing.stage, 'account');
});

test('interrupting the employer is noted in feedback', async () => {
  const { hearing } = setup();
  const lines = await play(hearing, [...TO_RESPONSE.slice(0, -1), 'That is not true!']);
  assert.match(textOf(lines), /Please wait/);
  const feedback = await play(hearing, ['That talk was about the schedule.', 'no']);
  assert.match(textOf(feedback), /spoke while the employer was testifying/);
});

test('an invented follow-up is replaced', async () => {
  const { hearing, fallbacks } = setup({ followUp: async () => 'Why were you suspended on March 3?' });
  const lines = await play(hearing, ['yes', 'ready', 'I do', ACCOUNT]);
  assert.doesNotMatch(textOf(lines), /March/);
  assert.deepEqual(fallbacks, ['follow-up']);
});

test('the employer can only say pre-written lines', async () => {
  const { hearing } = setup({ pickAnswer: async () => 'You stole from the store.' });
  const lines = await play(hearing, [...TO_QUESTION, 'Why did you fire me?']);
  const scripted = [...latenessCase.employer.testimony, ...latenessCase.employer.answers].map((l) => l.text);
  for (const line of lines.filter((l) => l.speaker === 'employer')) assert.ok(scripted.includes(line.text));
});

test('model failures never break the hearing', async () => {
  const fail = async () => {
    throw new Error('offline');
  };
  const { hearing, fallbacks } = setup({ followUp: fail, pickAnswer: fail, feedback: fail });
  const lines = await play(hearing, [...TO_QUESTION, 'I want to know who else was present']);
  assert.equal(hearing.stage, 'retry');
  assert.match(textOf(lines), /just the two of us/); // keyword rules still find the right answer
  assert.match(textOf(lines), /You said: "/);
  assert.deepEqual(fallbacks.sort(), ['employer answer', 'feedback', 'follow-up']);
});

test('unsafe feedback is dropped', async () => {
  const { hearing } = setup({ feedback: async () => [{ quote: 'I never got warned', note: 'You will win.' }] });
  assert.doesNotMatch(textOf(await play(hearing, [...TO_QUESTION, 'no'])), /win|never got warned/);
});

test('common questions skip the model; unusual ones use it', async () => {
  let calls = 0;
  const pickAnswer = async () => {
    calls += 1;
    return 'A_UNKNOWN';
  };
  const common = setup({ pickAnswer }).hearing;
  assert.match(textOf(await play(common, [...TO_QUESTION, 'Was anyone else in the room?'])), /just the two of us/);
  assert.equal(calls, 0);
  const unusual = setup({ pickAnswer }).hearing;
  assert.match(textOf(await play(unusual, [...TO_QUESTION, 'How long have you been a manager?'])), /do not have an answer/);
  assert.equal(calls, 1);
});
