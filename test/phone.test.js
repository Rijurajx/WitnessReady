import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
import { buildOwnCase } from '../src/cases/own.js';
import { OfflineModel } from '../src/model.js';
import { VOICES } from '../src/phone.js';
import { createPhoneLine } from '../src/phone-line.js';
import { AUTH_TOKEN, FakeCall, PUBLIC_URL, sign, startServer } from './support/fake-twilio.js';

const QUICK = { silence: 5_000, testimonyPause: 20, fastestSpeech: 0, slowestSpeech: 0 };

async function setup(t, { model = {}, timing = {}, ...options } = {}) {
  const logs = [];
  const { port, stop } = await startServer({
    createModel: () => Object.assign(new OfflineModel(), model),
    timing: { ...QUICK, ...timing },
    log: (...parts) => logs.push(parts.join(' ')),
    ...options,
  });
  t.after(stop);
  const dial = (dialOptions) => FakeCall.dial(port, dialOptions);
  return { port, dial, logs };
}

async function toTestimony(call) {
  await call.hears(/Would you like to begin/);
  call.say('Um, yes.');
  await call.hears(/Say lateness/);
  call.say('Lateness.');
  await call.hears(/Say ready/);
  call.say('Ready.');
  await call.hears(/swear or affirm/);
  call.say('Yes, I do.');
  await call.hears(/why did your job/);
  call.say('I was fired on November 14. My bus broke down.');
  await call.hears(/What happened first/);
  call.say('I called the store at 8:50.');
  await call.hears(/what warnings/);
  call.say('One written warning, on October 6.');
  assert.equal((await call.hears(/another way to get to work/)).speaker, 'employer');
  call.say('No, only the bus.');
  return call.hears(/late over and over/);
}

const postVoice = (port, signature, params = { CallSid: 'CA0' }) =>
  fetch(`http://127.0.0.1:${port}/voice`, {
    method: 'POST',
    headers: signature ? { 'x-twilio-signature': signature } : {},
    body: new URLSearchParams(params),
  });

test('answers a signed call with Conversation Relay instructions', async (t) => {
  const { port } = await setup(t);
  const params = { CallSid: 'CA0', From: '+18005550100' };
  const response = await postVoice(port, sign(`${PUBLIC_URL}/voice`, params), params);
  assert.equal(response.status, 200);
  const xml = await response.text();
  assert.match(xml, /<Connect><ConversationRelay /);
  assert.match(xml, /url="wss:\/\/practice\.example\.com\/call"/);
  assert.match(xml, /ttsProvider="Google"/);
  assert.match(xml, /events="speaker-events"/);
});

test('refuses requests that Twilio did not sign', async (t) => {
  const { port } = await setup(t);
  assert.equal((await postVoice(port)).status, 403);
  assert.equal((await postVoice(port, 'wrong')).status, 403);
  for (const headers of [{}, { 'x-twilio-signature': 'wrong' }]) {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/call`, { headers });
    const [error] = await once(ws, 'error');
    assert.match(error.message, /403/);
  }
});

test('will not start without a Twilio token or a secure address', () => {
  assert.throws(() => createPhoneLine({ publicUrl: PUBLIC_URL }), /TWILIO_AUTH_TOKEN/);
  assert.throws(() => createPhoneLine({ authToken: AUTH_TOKEN, publicUrl: 'http://example.com' }), /https/);
});

test('plays a full call, with a different voice for each speaker', async (t) => {
  const { dial, logs } = await setup(t);
  const call = await dial();
  const testimony = await toTestimony(call);
  assert.equal(testimony.speaker, 'employer');
  // The caller stays quiet, so the employer continues.
  assert.equal((await call.hears(/October 28 I sat Jordan down/)).speaker, 'employer');
  assert.equal((await call.hears(/How do you respond/)).speaker, 'referee');
  call.say('We only talked about the holiday schedule.');
  await call.hears(/You may ask up to three/);
  call.say('Did you write down the October 28 warning?');
  assert.equal((await call.hears(/did not write it down/)).speaker, 'employer');
  await call.hears(/another question/);
  call.say('No.');
  await call.hears(/like to add/);
  call.say('No, that is everything.');
  assert.equal((await call.hears(/You said: "/)).speaker, 'guide');
  await call.hears(/try your response/);
  call.say('No thanks.');
  await call.hears(/Goodbye/);
  await call.until(() => call.ended, 'for the call to end');
  assert.ok(!call.heard.some((l) => /Please wait/.test(l.text)));
  assert.deepEqual(call.errors, []);
  assert.ok(!logs.some((l) => /bus|warning|schedule/i.test(l)), 'the caller\'s words are not logged');
});

test('callers can choose another case, and its witness has a different voice', async (t) => {
  const { dial } = await setup(t);
  const script = [[/begin/, 'yes'], [/Say hours/, 'Hours.'], [/You are Riley Park/, null], [/Say ready/, 'ready'], [/good reason to quit.*swear/, 'I do'], [/why did you leave/, 'My hours were cut.']];
  const call = await dial();
  for (const [line, answer] of [...script, [/\?$/, 'It was sudden.'], [/try to fix the problem/, 'I asked twice.']]) {
    await call.hears(line);
    if (answer) call.say(answer);
  }
  assert.equal((await call.hears(/wait to see if your hours/)).speaker, 'employer');
  assert.equal(call.employerVoice, VOICES.man);
  assert.deepEqual(call.errors, []);
});

test('a caller can enter the code of their own case on the keypad', async (t) => {
  const asked = [];
  const own = buildOwnCase({ real: true, ended: 'quit', role: 'manager', voice: 'man', facts: [{ date: 'May 3', text: 'You asked for a mask.' }], claims: ['The worker never asked.'], answers: {} });
  const { dial } = await setup(t, { findCase: async (code) => (asked.push(code), code === '012345' ? own : null) });
  const call = await dial();
  const press = (keys) => { for (const digit of keys) call.send({ type: 'dtmf', digit }); };
  await call.hears(/begin/);
  press('99'); // too early, so ignored
  call.say('yes');
  await call.hears(/say my case/);
  call.say('My case.');
  await call.hears(/six-digit code/);
  press('77*999999');
  await call.hears(/could not find/);
  press('012345');
  await call.hears(/May 3\. You asked for a mask/);
  assert.deepEqual(asked, ['999999', '012345']);
  assert.deepEqual(call.errors, []);
});

test('talking over the employer brings in the referee', async (t) => {
  const { dial } = await setup(t, { timing: { testimonyPause: 2_000 } });
  const call = await dial();
  const testimony = await toTestimony(call);
  assert.equal(testimony.interruptible, true);
  call.send({ type: 'interrupt', utteranceUntilInterrupt: 'Jordan was late', durationUntilInterruptMs: 900 });
  call.say('That is not true!');
  const warning = await call.hears(/Please wait/);
  assert.equal(warning.speaker, 'referee');
  assert.equal(warning.interruptible, false);
  await call.hears(/How do you respond/);
  call.say('That talk was about the schedule.');
  await call.hears(/You may ask up to three/);
  call.say('No.');
  await call.hears(/like to add/);
  call.say('No.');
  await call.hears(/spoke while the employer was testifying/);
});

test('the employer waits while the caller is speaking', async (t) => {
  const { dial } = await setup(t, { timing: { testimonyPause: 60 } });
  const call = await dial();
  await toTestimony(call);
  call.send({ type: 'info', name: 'clientSpeaking', value: 'on' });
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.ok(!call.heard.some((l) => /I sat Jordan down/.test(l.text)));
  call.send({ type: 'info', name: 'clientSpeaking', value: 'off' });
  await call.hears(/October 28 I sat Jordan down/);
});

test('checks on a silent caller, then ends the call', async (t) => {
  const { dial } = await setup(t, { timing: { silence: 30 } });
  const call = await dial();
  await call.hears(/Take your time/);
  await call.hears(/Take your time/);
  await call.hears(/Goodbye/);
  await call.until(() => call.ended, 'for the call to end');
});

test('stop works while Gemini is still replying', async (t) => {
  let release;
  const { dial } = await setup(t, { model: { followUp: () => new Promise((resolve) => (release = resolve)) } });
  const call = await dial();
  await call.hears(/begin/);
  call.say('yes');
  await call.hears(/Say lateness/);
  call.say('lateness');
  await call.hears(/Say ready/);
  call.say('ready');
  await call.hears(/swear/);
  call.say('I do');
  await call.hears(/why did your job/);
  call.say('My bus broke down.');
  await new Promise((resolve) => setTimeout(resolve, 50));
  call.say('and another thing');
  call.say('Stop.');
  await new Promise((resolve) => setTimeout(resolve, 50));
  release('What happened next?');
  await call.hears(/Goodbye/);
  assert.ok(!call.heard.some((l) => /What happened next/.test(l.text)));
});

test('hanging up mid-reply is safe', async (t) => {
  let release;
  const { dial, logs } = await setup(t, { model: { followUp: () => new Promise((resolve) => (release = resolve)) } });
  const call = await dial();
  for (const [line, answer] of [[/begin/, 'yes'], [/Say lateness/, 'lateness'], [/Say ready/, 'ready'], [/swear/, 'I do'], [/why did your job/, 'My bus broke down.']]) {
    await call.hears(line);
    call.say(answer);
  }
  await new Promise((resolve) => setTimeout(resolve, 50));
  call.hangUp();
  await call.until(() => call.closed, 'for hang up');
  release('What happened next?');
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.ok(logs.includes('call ended'));
  assert.ok(!logs.some((l) => l.startsWith('message failed')));
});

test('ends at the time limit and turns away extra callers', async (t) => {
  const { dial, port } = await setup(t, { timing: { maxCall: 150 }, maxCalls: 1 });
  const call = await dial();
  const params = { CallSid: 'CA1' };
  const busy = await postVoice(port, sign(`${PUBLIC_URL}/voice`, params), params);
  assert.match(await busy.text(), /busy right now/);
  await call.hears(/Goodbye/);
  await call.until(() => call.ended, 'for the call to end');
});

test('bad messages do not end the call', async (t) => {
  const { dial, logs } = await setup(t);
  const call = await dial();
  await call.hears(/begin/);
  call.ws.send('not json');
  call.send({ type: 'something-new' });
  call.say('Repeat.');
  await call.hears(/Would you like to begin/);
  assert.ok(logs.some((l) => l.startsWith('message failed')));
});
