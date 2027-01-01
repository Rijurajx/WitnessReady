import test from 'node:test';
import assert from 'node:assert/strict';
import { CASES, latenessCase } from '../src/cases/index.js';
import { Hearing } from '../src/hearing.js';
import { OfflineModel } from '../src/model.js';

const ACCOUNT = 'I was fired on November 14 because my bus broke down and I got in at 9:25.';
const TO_RESPONSE = ['yes', 'ready', 'I do', ACCOUNT, 'I called the store at 8:50.', 'One written warning, on October 6.', 'No, that bus is the only way.', ''];
const TO_QUESTION = [...TO_RESPONSE, 'We talked on October 28, but only about the holiday schedule.'];

function setup(overrides = {}, caseFile = latenessCase) {
  const fallbacks = [];
  const model = Object.assign(new OfflineModel(), overrides);
  const hearing = new Hearing({ caseFile, model, onFallback: (what) => fallbacks.push(what) });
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
  const feedback = await play(hearing, [...TO_QUESTION, 'Did you write down the October 28 warning?', 'no', 'Nothing to add.']);
  assert.ok(feedback.some((l) => l.quote && (ACCOUNT + TO_QUESTION.join(' ')).includes(l.quote)));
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
  const inputs = [...TO_QUESTION, 'no', 'no'];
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
  const feedback = await play(hearing, ['That talk was about the schedule.', 'no', 'no']);
  assert.match(textOf(feedback), /spoke while the employer was testifying/);
});

test('a follow-up that is not on the list, or does not fit, is replaced', async () => {
  const { hearing, fallbacks } = setup({ followUp: async () => 'Why were you suspended on March 3?' });
  const lines = await play(hearing, ['yes', 'ready', 'I do', ACCOUNT]);
  assert.doesNotMatch(textOf(lines), /March/);
  assert.deepEqual(fallbacks, ['follow-up']);
  const quit = setup({ followUp: async () => 'F_DECIDE' }).hearing; // asks why they quit, but they were fired
  assert.doesNotMatch(textOf(await play(quit, ['yes', 'ready', 'I do', ACCOUNT])), /decide to leave/);
});

test('the employer can only say pre-written lines, in every case', async () => {
  for (const caseFile of CASES) {
    const { testimony, answers, crossQuestion } = caseFile.employer;
    const scripted = [...testimony, ...answers, crossQuestion].map((l) => l.text);
    const { hearing } = setup({ pickAnswer: async () => 'You stole from the store.' }, caseFile);
    const spoken = [];
    for (const input of ['yes', 'ready', 'I do', 'It just ended.', 'One day.', 'I am not sure.', 'I do not know.', '', 'I see it differently.', 'Why did you fire me?', 'no', 'no', 'no']) {
      spoken.push(...(await hearing.hear(input)));
    }
    assert.ok(hearing.done);
    const employer = spoken.filter((l) => l.speaker === 'employer');
    assert.deepEqual(employer.map((l) => l.text), [crossQuestion, ...testimony, answers.at(-1)].map((l) => l.text));
    for (const line of employer) assert.ok(scripted.includes(line.text) && line.source === 'fictional_case');
  }
});

test('the employer gets one question, and the caller up to three', async () => {
  const { hearing } = setup();
  const asked = await play(hearing, TO_RESPONSE.slice(0, 6));
  assert.equal(hearing.stage, 'cross_question');
  assert.deepEqual(asked.map((l) => l.speaker), ['referee', 'employer']);
  await play(hearing, [...TO_RESPONSE.slice(6), 'We only talked about the holiday schedule.']);
  assert.match(textOf(await hearing.hear('yes')), /Go ahead and ask/);
  assert.match(textOf(await hearing.hear('Was anyone else in the room?')), /two of us in my office.\n.*another question/);
  assert.match(textOf(await hearing.hear('No, but did you write down the second warning?')), /did not write it down/);
  const last = await hearing.hear('What is the rule about being late?');
  assert.equal(hearing.stage, 'closing');
  assert.match(textOf(last), /clocked in.*\n.*anything you would like to add/);
});

test('there are several ways to say "no more questions"', async () => {
  for (const words of ['No.', 'No, thank you.', "That's all.", 'I’m done', 'No, I don’t have any questions for her right now.', 'None.']) {
    const { hearing } = setup();
    await play(hearing, [...TO_QUESTION, words]);
    assert.equal(hearing.stage, 'closing', words);
  }
});

test('the caller gets a final word', async () => {
  const { hearing } = setup();
  await play(hearing, [...TO_QUESTION, 'no']);
  assert.match(textOf(await hearing.hear('yes')), /Go ahead/);
  assert.equal(hearing.stage, 'closing');
  assert.match(textOf(await hearing.hear('I always called when I was going to be late.')), /ends the practice hearing/);
  assert.equal(hearing.stage, 'retry');
});

test('without a case, the caller chooses one', async () => {
  const picks = { 'Lateness.': 0, 'the first one': 0, 'number two': 1, 'the second one': 1, 'Um, hours please': 1, 'The phone one': 2, 3: 2, 'I was accused of breaking a rule': 2 };
  for (const [words, index] of Object.entries(picks)) {
    const { hearing } = setup({}, null);
    assert.match(textOf(await hearing.hear('yes')), /Say lateness.*Say hours.*Say phone/);
    const lines = await hearing.hear(words);
    assert.equal(hearing.caseFile, CASES[index], words);
    assert.equal(lines[0].text, CASES[index].briefing);
  }
  const { hearing } = setup({}, null);
  await play(hearing, ['yes', 'lateness or hours']);
  assert.equal(hearing.stage, 'choose');
  assert.match(textOf(await hearing.hear('bananas')), /did not catch/);
});

test('model failures never break the hearing', async () => {
  const fail = async () => {
    throw new Error('offline');
  };
  const { hearing, fallbacks } = setup({ followUp: fail, pickAnswer: fail, feedback: fail });
  const answer = await play(hearing, [...TO_QUESTION, 'I want to know who else was present']);
  assert.match(textOf(answer), /just the two of us/); // keyword rules still find the right answer
  const lines = await play(hearing, ['no', 'no']);
  assert.equal(hearing.stage, 'retry');
  assert.ok(lines.some((l) => l.quote));
  assert.deepEqual(fallbacks.sort(), ['employer answer', 'feedback', 'follow-up']);
});

test('a clear guess comes first in the feedback, even if the AI misses it', async () => {
  const { hearing } = setup({ feedback: async () => [{ quote: 'I called the store', note_id: 'N_FIRSTHAND' }, { quote: 'One written warning', note_id: 'N_DIRECT' }] });
  const inputs = [...TO_QUESTION];
  inputs[3] = 'I was fired because my bus broke down and I think I got in around 9:25.';
  const shown = (await play(hearing, [...inputs, 'no', 'no'])).filter((l) => l.quote);
  assert.deepEqual(shown.map((l) => l.quote), ['I think I got in around 9:25', 'I called the store']);
  assert.match(shown[0].text, /sounded like a guess/);
});

test('feedback that does not fit the words is dropped', async () => {
  const { hearing } = setup({ feedback: async () => [
    { quote: 'I never got warned', note_id: 'N_DATE' }, // never said
    { quote: 'I called the store', note_id: 'N_GUESS' }, // not a guess
    { quote: 'I called the store', note_id: 'N_WIN' }, // not on the list
    { quote: 'I called the store', note_id: 'N_FIRSTHAND' },
  ] });
  const lines = await play(hearing, [...TO_QUESTION, 'no', 'no']);
  assert.deepEqual(lines.filter((l) => l.quote).map((l) => l.quote), ['I called the store']);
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

test('an answer can be prepared early, and is used only for the same question', async () => {
  const asked = [];
  const pickAnswer = async ({ question }) => (asked.push(question), 'A_UNKNOWN');
  const { hearing } = setup({ pickAnswer });
  hearing.prepare('How long have you worked there?');
  await play(hearing, TO_QUESTION);
  assert.deepEqual(asked, [], 'only questions to the witness are prepared');
  hearing.prepare('How long have you');
  hearing.prepare('How long have you worked there?');
  hearing.prepare('How long have you worked there?');
  assert.match(textOf(await hearing.hear('How long have you worked there?')), /do not have an answer/);
  assert.deepEqual(asked, ['How long have you', 'How long have you worked there?'], 'the same words are sent once');
  await hearing.hear('Why did you not call me back?');
  assert.equal(asked.at(-1), 'Why did you not call me back?');
  for (const words of ['stop', 'no', 'repeat that', '']) hearing.prepare(words);
  for (let i = 0; i < 9; i += 1) hearing.prepare(`How many people number ${i}?`);
  assert.equal(asked.length, 6, 'at most three early tries for a question');
  assert.equal(hearing.stage, 'question');
});
