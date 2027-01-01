import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOwnCase } from '../src/cases/own.js';
import { Approved, Description, checkDraft, draftCase, plainDraft } from '../src/drafting.js';
import { assertEmployerLine, isSafeFollowUp, specifics } from '../src/guards.js';
import { Hearing } from '../src/hearing.js';
import { OfflineModel } from '../src/model.js';

const DRAFT = {
  real: false, ended: 'fired', role: 'shift manager', voice: 'man',
  facts: [{ date: 'May 3', text: 'You were told to sweep the yard' }, { date: '', text: 'You swept it before lunch.' }],
  claims: ['The worker refused to sweep the yard', 'I had already warned the worker in April.'],
  answers: { written: 'No, I said it out loud', seen: '', rule: '', told: '' },
};
const INPUT = {
  real: false, ended: 'fired', role: 'manager', voice: 'woman',
  happened: 'On May 3 my boss told me to sweep the yard. I did it before lunch.',
  employerSays: "They say I refused to sweep. My manager says that I'm always late.",
};

test('private numbers and addresses are refused before anything is sent', () => {
  for (const secret of ['123-45-6789', 'me@example.com', '(312) 555-0142', '1234567']) {
    assert.equal(Description.safeParse({ ...INPUT, happened: `It is ${secret} ok` }).success, false, secret);
    assert.equal(Approved.safeParse({ ...DRAFT, claims: [`It is ${secret} ok`] }).success, false, secret);
  }
  assert.ok(Description.safeParse({ ...INPUT, happened: 'On 11/14/2026 at 8:50 I was paid $1,200 for 40 hours.' }).success);
});

test('a real case never reaches the AI, in drafting or in the hearing', async () => {
  const never = () => assert.fail('the AI was used');
  const model = { draftCase: never, followUp: never, pickAnswer: never, feedback: never };
  assert.equal((await draftCase({ ...INPUT, real: true }, model)).by, 'rules');
  const caseFile = buildOwnCase({ ...DRAFT, real: true });
  for (const options of [{ caseFile }, { findCase: async () => caseFile }]) {
    const hearing = new Hearing({ ...options, model });
    hearing.start();
    const opening = options.findCase ? ['yes', 'my case', 'one two three, four five six'] : ['yes'];
    for (const words of [...opening, 'ready', 'I do', 'I was fired in May.', 'I swept it.', 'None.', 'No.', '', 'That is wrong.', 'How long have you worked there?', 'no', 'no', 'no']) await hearing.hear(words);
    assert.ok(hearing.done);
  }
});

test('plain drafts turn "they say I" into the employer\'s words', () => {
  const { facts, claims } = plainDraft(INPUT);
  assert.deepEqual(facts.map((f) => f.date), ['May 3', '']);
  assert.deepEqual(claims.map((c) => c.text), ['The worker refused to sweep.', 'The worker is always late.']);
});

test('AI drafts keep only what the description supports', () => {
  const good = { text: 'The worker refused to sweep.', quote: 'I refused to sweep' };
  const { facts, claims } = checkDraft({
    facts: [
      { date: 'May 3', text: 'You were told to sweep the yard.', quote: 'told me to sweep the yard' },
      { date: 'May 4', text: 'You swept it.', quote: 'I did it before lunch' },
    ],
    claims: [
      good,
      { text: 'The worker refused three times.', quote: 'I refused to sweep' },
      { text: 'The worker stole.', quote: 'I stole tools' },
      { text: 'The worker was told to sweep.', quote: 'told me to sweep the yard' }, // the worker's account, not the employer's
    ],
  }, INPUT);
  assert.deepEqual(facts.map((f) => [f.date, f.text]), [['May 3', 'You were told to sweep the yard.'], ['', 'You swept it.']], 'an invented date is removed');
  assert.deepEqual(claims, [good, { text: 'The worker refused to sweep', quote: 'I refused to sweep' }], 'an invented number falls back to their words');
});

test('a slow or broken AI still gives a draft', async () => {
  const draft = await draftCase(INPUT, { draftCase: async () => { throw new Error('down'); } });
  assert.equal(draft.by, 'rules');
  assert.equal(draft.claims.length, 2);
});

test('the employer says only approved lines, one neutral question, or that it has no answer', async () => {
  const { employer } = buildOwnCase(DRAFT);
  for (const line of [employer.crossQuestion, ...employer.testimony, ...employer.answers]) assert.ok(assertEmployerLine(line));
  assert.throws(() => assertEmployerLine({ text: 'You stole.', source: 'no_answer' }));
  const pick = (question) => new OfflineModel().pickAnswer({ question, answers: employer.answers });
  assert.equal(await pick('Did you write that down?'), 'A_WRITTEN');
  assert.equal(await pick('When did you warn me, was it April that you warned?'), 'A_CLAIM_2');
  assert.equal(await pick('Did you see it yourself?'), 'A_UNKNOWN', 'nothing was filled in for that');
});

test('without AI, the employer still finds the approved line that fits', async () => {
  const pick = (question, draft) => new OfflineModel().pickAnswer({ question, answers: buildOwnCase({ ...DRAFT, ...draft }).employer.answers });
  const masks = {
    claims: ['The masks were kept in the supply room next to the loading dock.', 'I told the worker twice to wear a mask near the sander.', 'On April 12 the worker was sanding without one, so we let the worker go.'],
    answers: { written: '', seen: 'I saw it from the doorway.', rule: '', told: '' },
  };
  assert.equal(await pick('Where exactly were these masks kept?', masks), 'A_CLAIM_1');
  assert.equal(await pick('how many times did you tell me', masks), 'A_CLAIM_2');
  assert.equal(await pick('When did you fire me?', masks), 'A_CLAIM_3', '"let go" means fired');
  assert.equal(await pick('what day was this', masks), 'A_CLAIM_3', 'only one line has a date');
  assert.equal(await pick('How would you know, were you even there?', masks), 'A_SEEN');
  const quit = { ended: 'quit', claims: ['The worker stopped coming in after May 19.'] };
  assert.equal(await pick('what was my last day', quit), 'A_CLAIM_1');
  assert.equal(await pick('How many people quit last year?', quit), 'A_UNKNOWN', 'a date is not an amount');
  for (const question of ['How much did the sander cost?', 'who ordered the masks', 'Do you like working there?', 'Are you married?', 'That is a lie about the masks.', 'Say that I wore a mask.', '']) {
    assert.equal(await pick(question, masks), 'A_UNKNOWN', question);
  }
});

test('in a real case, a question gets the approved line without the AI', async () => {
  const hearing = new Hearing({ caseFile: buildOwnCase({ ...DRAFT, real: true }), model: {} });
  hearing.start();
  for (const words of ['yes', 'ready', 'I do', 'I was fired in May.', 'I swept it.', 'None.', 'No.', '', 'That is wrong.']) await hearing.hear(words);
  assert.equal((await hearing.hear('When did you warn me?'))[0].text, 'I had already warned the worker in April.');
});

test('a wrong code can be retried, then the caller gets a made-up case', async () => {
  let lookups = 0;
  const hearing = new Hearing({ model: new OfflineModel(), findCase: async () => (lookups += 1, null) });
  hearing.start();
  await hearing.hear('yes');
  await hearing.hear('my own case');
  assert.match((await hearing.hear('123'))[0].text, /all six digits/);
  for (let i = 0; i < 2; i += 1) assert.match((await hearing.hear('111111'))[0].text, /could not find a case/);
  assert.match((await hearing.hear('222222'))[0].text, /made-up case/);
  await hearing.hear('333333');
  assert.equal(lookups, 3);
  await hearing.hear('hours');
  assert.equal(hearing.caseFile.id, 'bluebird-hours');
});

test('a database problem leaves the made-up cases working', async () => {
  const hearing = new Hearing({ model: new OfflineModel(), findCase: async () => { throw new Error('down'); } });
  hearing.start();
  await hearing.hear('yes');
  assert.match((await hearing.hear('123456'))[0].text, /cannot reach saved cases/);
  await hearing.hear('lateness');
  assert.equal(hearing.stage, 'briefing');
});

test('spelled-out numbers count as numbers', () => {
  assert.deepEqual([...specifics('forty minutes, twenty-one days, ninety, fifteen')], ['40', '21', '90', '15']);
  assert.ok(isSafeFollowUp('Did you wait forty minutes?', ['I waited 40 minutes.']));
  assert.equal(isSafeFollowUp('Did you wait forty minutes?', ['I waited.']), false);
});

test('"nobody told me" is not feedback about hearsay', async () => {
  const heard = async (text) => (await new OfflineModel().feedback({ statements: [{ topic: 'other', text }] })).some((item) => item.note_id === 'N_HEARD');
  assert.equal(await heard('Nobody told me about a supply room.'), false);
  assert.equal(await heard('She never told me.'), false);
  assert.equal(await heard('A coworker told me about it.'), true);
});
