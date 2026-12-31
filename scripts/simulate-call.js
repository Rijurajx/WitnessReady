// Plays one phone call against the real server, without Twilio or a phone.
// Usage: npm run phone:simulate            (real Gemini replies)
//        npm run phone:simulate -- --offline
//        npm run phone:simulate -- --own        (a case written on the website, opened by its code)
import { buildOwnCase } from '../src/cases/own.js';
import { GeminiModel, OfflineModel } from '../src/model.js';
import { FakeCall, startServer } from '../test/support/fake-twilio.js';

const offline = process.argv.includes('--offline');
const own = process.argv.includes('--own');
const CODE = '204816';
const OWN = buildOwnCase({
  real: false, ended: 'quit', role: 'warehouse manager', voice: 'man',
  facts: [{ date: 'May 3', text: 'You asked for a dust mask. Nobody gave you one.' }, { date: 'May 10', text: 'You asked again.' }, { date: 'May 20', text: 'You left.' }],
  claims: ['The worker never asked for a mask.', 'Masks were in the supply room the whole time.'],
  answers: { written: '', seen: 'No, a coworker told me.', rule: '', told: '' },
});
const { port, stop } = await startServer({
  createModel: () => (offline ? new OfflineModel() : new GeminiModel()),
  findCase: async (code) => (code === CODE ? OWN : null),
  timing: { testimonyPause: 300, fastestSpeech: 0, slowestSpeech: 0 },
  log: (...parts) => console.log(`  [${parts.join(' ')}]`),
});

let spokeAt = 0;
const call = await FakeCall.dial(port, {
  onLine: ({ speaker, text }) => {
    const wait = spokeAt ? ` (${Math.round(performance.now() - spokeAt)} ms)` : '';
    spokeAt = 0;
    console.log(`${speaker.toUpperCase()}${wait}: ${text}`);
  },
});

const OWN_SCRIPT = [
  [/begin\?/, 'Yes.'],
  [/Say lateness/, 'My case.'],
  [/six-digit code/, { keys: CODE }],
  [/Say ready/, 'Ready.'],
  [/swear or affirm/, 'Yes, I do.'],
  [/why did you leave/, 'I left on May 20th because the dust made me cough and nobody gave me a mask.'],
  [/\?$/, 'I asked my supervisor on May 3rd and again on May 10th.'],
  [/try to fix/, 'I asked for a mask twice.'],
  [/talk to anyone/, 'Yes, my supervisor.'],
  [/How do you respond/, 'I did ask. Nobody told me about a supply room.'],
  [/You may ask up to three/, 'How do you know I never asked?'],
  [/another question/, 'Where exactly were these masks kept?'],
  [/last question|another question/, 'How many people work in the warehouse?'],
  [/like to add/, 'No.'],
  [/try your response/, 'No, thank you.'],
];
const SCRIPT = own ? OWN_SCRIPT : [
  [/begin\?/, 'Um, yes.'],
  [/Say lateness/, 'Lateness, please.'],
  [/Say ready/, 'Ready.'],
  [/swear or affirm/, 'Yes, I do.'],
  [/why did your job/, 'I was fired on November 14th for being late. My bus broke down, and I think I got in around 9:25.'],
  [/\?$/, 'I called the store at 8:50 and said the bus had broken down.'],
  [/what warnings/, 'I got one written warning, on October 6th.'],
  [/another way to get to work/, 'No, that bus is the only one that goes there.'],
  [/late over and over/, 'That is not true!'],
  [/How do you respond/, 'We did talk on October 28th, but only about the holiday schedule.'],
  [/You may ask up to three/, 'Was anyone else in the room for that talk?'],
  [/another question/, 'No, that is all.'],
  [/like to add/, 'Just that I always called when I was running late.'],
  [/try your response/, 'No, thank you.'],
];
for (const [line, reply] of SCRIPT) {
  await call.hears(line, 20_000);
  // Leave time for the warm-up, as a real greeting would. The interruption has to be immediate.
  if (reply !== 'That is not true!') await new Promise((resolve) => setTimeout(resolve, 1_500));
  console.log(`CALLER: ${reply.keys ? `[presses ${reply.keys}]` : reply}`);
  spokeAt = performance.now();
  if (reply.keys) for (const digit of reply.keys) call.send({ type: 'dtmf', digit });
  else call.say(reply);
}
await call.until(() => call.closed, 'for the call to end', 20_000);
await stop();
console.log(call.errors.length ? `\nPROBLEMS: ${call.errors.join('; ')}` : '\nCall finished. Every message matched Twilio\'s documented format.');
process.exitCode = call.errors.length ? 1 : 0;
