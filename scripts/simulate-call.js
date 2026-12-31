// Plays one phone call against the real server, without Twilio or a phone.
// Usage: npm run phone:simulate            (real Gemini replies)
//        npm run phone:simulate -- --offline
import { GeminiModel, OfflineModel } from '../src/model.js';
import { FakeCall, startServer } from '../test/support/fake-twilio.js';

const offline = process.argv.includes('--offline');
const { port, stop } = await startServer({
  createModel: () => (offline ? new OfflineModel() : new GeminiModel()),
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

const SCRIPT = [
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
  console.log(`CALLER: ${reply}`);
  spokeAt = performance.now();
  call.say(reply);
}
await call.until(() => call.closed, 'for the call to end', 20_000);
await stop();
console.log(call.errors.length ? `\nPROBLEMS: ${call.errors.join('; ')}` : '\nCall finished. Every message matched Twilio\'s documented format.');
process.exitCode = call.errors.length ? 1 : 0;
