import { FICTIONAL, RECORD } from './shared.js';

const EVENING = /\b(evenings?|night shifts?|late shifts?)\b/;
const OFFER = /\b(offer(ed|ing)?|offers)\b/;
const aboutOffer = (q) => OFFER.test(q) || EVENING.test(q);
const SENT = /\b(text(ed)?|e-?mail(ed)?|message(d)?)\b/;

export const hoursCase = {
  id: 'bluebird-hours',
  title: 'Quit after a cut in hours',
  summary: 'Your schedule dropped from 40 hours a week to 22, so you left.',
  practices: 'Explaining what you tried before you left, in order.',
  choice: { say: 'hours', about: 'for quitting after your hours were cut', match: /\b(hours?|quit|quitting|cut|second|(number|case) two)\b|^(two|2)\W*$/i },

  player: { name: 'Riley Park', first: 'Riley' },
  setting: 'You folded and pressed laundry at Bluebird Laundry, a made-up business, until September 26.',
  briefing:
    'You are Riley Park. You folded and pressed laundry at Bluebird Laundry, a made-up business. ' +
    'You were hired in March for full-time day shifts, 40 hours a week. Here is what you know. ' +
    'On September 8 the new schedule gave you only 22 hours. ' +
    'On September 10 you asked your manager for your hours back. He said he would see what he could do, and that evenings might open up. He never offered you a shift. ' +
    'On September 17 you texted him about it, and he did not reply. ' +
    'On September 26 you told him you were leaving, and you finished your shift.',

  facts: [
    { date: 'March', text: 'You were hired for full-time day shifts, 40 hours a week.' },
    { date: 'September 8', text: 'The new schedule gave you only 22 hours.' },
    { date: 'September 10', text: 'You asked for your hours back. Your manager said he’d see what he could do, and that evenings might open up. He never offered you a shift.' },
    { date: 'September 17', text: 'You texted him about it. He didn’t reply.' },
    { date: 'September 26', text: 'You told him you were leaving, and you finished your shift.' },
  ],

  refereeFacts: [
    'The claimant, Riley Park, worked at Bluebird Laundry.',
    'The employer says the claimant quit on September 26.',
  ],
  referee: {
    issue: 'Today’s question is whether you had a good reason to quit, one that came from your employer.',
    account: 'In your own words, why did you leave your job at Bluebird Laundry?',
    keyQuestion: 'Before you left, what, if anything, did you do to try to fix the problem?',
    retry: 'Once more. The employer says you were offered evening shifts and turned them down. How do you respond?',
  },

  employer: {
    name: 'Mr. Doyle',
    role: 'manager at Bluebird Laundry',
    voice: 'man',

    crossQuestion: { id: 'Q1', source: FICTIONAL, text: 'Why didn’t you wait to see if your hours came back?' },

    testimony: [
      {
        id: 'T1',
        source: FICTIONAL,
        text: 'Business was slow, so I cut everyone’s hours for a few weeks. It was temporary.',
      },
      {
        id: 'T2',
        source: FICTIONAL,
        text: 'I offered Riley evening shifts to make up the time, and Riley turned them down. Then on September 26 Riley quit.',
      },
    ],

    answers: [
      {
        id: 'A_OFFER_RECORD',
        source: FICTIONAL,
        topic: 'whether the offer of evening shifts was written down, texted or documented',
        text: 'No. I said it in person. I did not put it in writing.',
        instant: (q) => aboutOffer(q) && (RECORD.test(q) || SENT.test(q)) && !/\btemporary\b/.test(q),
        loose: /(offer|evening).*(writ|wrote|text|e-?mail|proof|record|paper)|(writ|wrote|text|e-?mail|proof|record|paper).*(offer|evening)/,
      },
      {
        id: 'A_OFFER_WHEN',
        source: FICTIONAL,
        topic: 'when the evening shifts were offered',
        text: 'It was on September 10, when we talked about the schedule.',
        instant: (q) => aboutOffer(q) && /\b(when|what (day|date)|which day)\b.*\b(you|offer(ed)?|he)\b/.test(q) && !/\b(open|start(ed)?|available)\b/.test(q) && !RECORD.test(q) && !SENT.test(q),
        loose: /when.*offer|what (day|date).*offer/,
      },
      {
        id: 'A_OPENING',
        source: FICTIONAL,
        topic: 'whether evening shifts were really open, or which days and hours they were',
        text: 'One was opening up. I had not set the days yet.',
        instant: (q) =>
          EVENING.test(q) && !RECORD.test(q) && !SENT.test(q) &&
          /\b(open(ing)?|available|exist(ed)?)\b|\b(what|which|how many) (days?|hours|times?|evenings?|evening shifts?|shifts?)\b/.test(q) && !/\b(what|which) (day|date) did you\b/.test(q),
        loose: /evening|open|available/,
      },
      {
        id: 'A_TEMPORARY',
        source: FICTIONAL,
        topic: 'whether the claimant was told that the cut in hours was temporary',
        text: 'I thought that was clear. I did not put it on the schedule.',
        instant: (q) => /\b(temporary|temporarily|a few weeks|short[- ]term)\b/.test(q) && /\b(tell|told|say|said|mention(ed)?|explain(ed)?|let me know|know|schedule|writing|written)\b/.test(q) && !aboutOffer(q),
        loose: /temporary|few weeks|how long/,
      },
      {
        id: 'A_TEXT',
        source: FICTIONAL,
        topic: 'the claimant’s text message on September 17, and why it was not answered',
        text: 'I saw it. I meant to answer.',
        instant: (q) => /\b(my|i|riley's?) (sent |had )?(you )?(a )?(text|message)(ed|s)?\b|\bseptember (the )?(17(th)?|seventeenth)\b/.test(q) && !aboutOffer(q) && !/\btemporary\b/.test(q),
        loose: /text|message|september 17|reply|respond/,
      },
      {
        id: 'A_WHO_CUT',
        source: FICTIONAL,
        topic: 'whose hours were cut, or whether other people lost hours too',
        text: 'Most of the day staff. I do not have the schedules with me.',
        instant: (q) => /\b(who else|whose|any(one|body) else|every(one|body)|other (people|workers|employees|staff)|only (me|one)|just (me|mine))\b/.test(q) && /\b(hours?|cut|schedules?)\b/.test(q) && !aboutOffer(q),
        loose: /who else|whose|anyone else|everyone|other (people|workers|staff)|only me/,
      },
      {
        id: 'A_UNKNOWN',
        source: FICTIONAL,
        topic: 'anything not covered by the other answers',
        text: 'I do not have an answer to that today.',
      },
    ],
  },
};
