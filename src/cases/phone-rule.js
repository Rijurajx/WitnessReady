import { FICTIONAL } from './shared.js';

const MEETING = /\b(meetings?|august (the )?(4(th)?|four(th)?)|remind(ed|er)?)\b/;
const DANA = /\b(dana|(shift )?lead|supervisor)\b/;
const HANDBOOK = /\b(handbook|policy|policies|rules?)\b/;
const WARNED = /\b(warn(ed|ing|ings)?|written up|write me up|wrote me up|disciplin(e|ed))\b/;

export const phoneRuleCase = {
  id: 'northline-phone',
  title: 'Accused of breaking a rule',
  summary: 'You read a text from your child’s school, and were fired that afternoon.',
  practices: 'Separating what you saw from what you were told.',
  choice: { say: 'phone', about: 'for being accused of breaking a phone rule', match: /\b(phones?|rules?|accused|third|(number|case) three)\b|^(three|3)\W*$/i },

  player: { name: 'Casey Moreno', first: 'Casey' },
  setting: 'You packed boxes at Northline Parcel, a made-up warehouse, until August 21.',
  briefing:
    'You are Casey Moreno. You packed boxes at Northline Parcel, a made-up warehouse. ' +
    'You were fired on August 21 for using your phone. Here is what you know. ' +
    'You signed for a handbook when you started. You do not remember a phone rule in it. ' +
    'Your shift lead, Dana, let people check messages at the edge of the packing floor. ' +
    'August 4 was your day off. ' +
    'On August 21 your child’s school texted. You stepped to the edge of the floor and read it. You were fired that afternoon.',

  facts: [
    { date: 'When you started', text: 'You signed for a handbook. You don’t remember a phone rule in it.' },
    { date: 'Most days', text: 'Your shift lead, Dana, let people check messages at the edge of the packing floor.' },
    { date: 'August 4', text: 'This was your day off.' },
    { date: 'August 21', text: 'Your child’s school texted. You stepped to the edge of the floor and read it. You were fired that afternoon.' },
  ],

  refereeFacts: [
    'The claimant, Casey Moreno, worked at Northline Parcel.',
    'The employer says the claimant was discharged on August 21 for using a phone on the packing floor.',
  ],
  referee: {
    issue: 'Today’s question is whether you were fired for knowingly breaking a work rule.',
    account: 'In your own words, why did your job at Northline Parcel end?',
    keyQuestion: 'What did you understand the rule about phones to be?',
    retry: 'Once more. The employer says the team was reminded about phones on August 4, and that you used one beside a moving conveyor belt. How do you respond?',
  },

  employer: {
    name: 'Mr. Grant',
    role: 'from human resources at Northline Parcel',
    voice: 'man',

    crossQuestion: { id: 'Q1', source: FICTIONAL, text: 'You signed for the handbook. Did you read it?' },

    testimony: [
      {
        id: 'T1',
        source: FICTIONAL,
        text: 'Phones are not allowed on the packing floor. It is in the handbook, and Casey signed for it.',
      },
      {
        id: 'T2',
        source: FICTIONAL,
        text:
          'We reminded the whole team at a meeting on August 4. ' +
          'Then on August 21 Casey was using a phone beside a moving conveyor belt, so we ended the employment.',
      },
    ],

    answers: [
      {
        id: 'A_FIRSTHAND',
        source: FICTIONAL,
        topic: 'whether the witness saw it personally on August 21, or how the witness knows about it',
        text: 'No, I did not see it myself. The shift lead reported it to me.',
        instant: (q) =>
          !MEETING.test(q) && !HANDBOOK.test(q) && !WARNED.test(q) &&
          /\b(did|were|have) you\b.*\b(see|there|present|witness|watch)\b|\bwho (told|reported|saw)\b|\bhow (do|did|would) you know\b/.test(q) && !/\b(any(one|body)|other|others|let|allow(ed)?)\b/.test(q),
        loose: /did you (personally )?see|were you there|who (told|reported|saw)|how do you know/,
      },
      {
        id: 'A_MEETING',
        source: FICTIONAL,
        topic: 'the August 4 meeting: whether the claimant was there or was working that day, or who attended',
        text: 'It was a team meeting. I do not have the sign-in sheet.',
        instant: (q) => MEETING.test(q) && /\b(i|me|casey|who|sign(ed)?|sheet|list|attend(ed|ance)?|day off|there)\b/.test(q) && !/\b(what|why|how|say|said)\b/.test(q),
        loose: /meeting|august 4|remind/,
      },
      {
        id: 'A_DANA',
        source: FICTIONAL,
        topic: 'whether Dana, the shift lead, let people check messages',
        text: 'Not that I know of. I have not asked.',
        instant: (q) => DANA.test(q) && /\b(let|lets|allow(s|ed)?|permit(s|ted)?|okay|ok|fine with|gave (us|me|people) permission)\b/.test(q) && !MEETING.test(q),
        loose: /dana|shift lead|let (us|people|me)|allowed/,
      },
      {
        id: 'A_WARNED',
        source: FICTIONAL,
        topic: 'whether the claimant had been warned before',
        text: 'Not in writing. The meeting was the reminder.',
        instant: (q) => WARNED.test(q) && /\b(i|me|casey|my|any|ever)\b/.test(q) && !DANA.test(q) && !MEETING.test(q) && !/\b(other|others|else)\b/.test(q),
        loose: /warn|written up|disciplin/,
      },
      {
        id: 'A_HARM',
        source: FICTIONAL,
        topic: 'whether anyone was hurt, anything was damaged, or work stopped',
        text: 'No one was hurt. It is a safety rule.',
        instant: (q) => /\b(hurt|injured|harmed|damaged?|accident)\b/.test(q) && /\b(any(one|body|thing)?|someone|was|did|were)\b/.test(q),
        loose: /hurt|injur|harm|damage|accident|stop/,
      },
      {
        id: 'A_HANDBOOK',
        source: FICTIONAL,
        topic: 'what the handbook or the rule says about phones',
        text: 'It says no personal phones on the packing floor.',
        instant: (q) => HANDBOOK.test(q) && /\b(what|where|which)\b.*\b(say|says|said|is|rule|policy|page|written)\b|\bdoes (it|the (handbook|rule|policy)) (really |actually )?(say|mention)\b/.test(q) && !DANA.test(q) && !MEETING.test(q),
        loose: /handbook|rule|policy/,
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
