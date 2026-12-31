import { FICTIONAL, RECORD } from './shared.js';

const OCT_28 = /\b(october (the )?(28(th)?|twenty[- ]eighth?)|28th|twenty[- ]eighth|second (warning|one)|verbal)\b/;
const OCT_6 = /\b(october (the )?(6(th)?|six(th)?)|6th|first (warning|one|written)|written warning)\b/;

export const latenessCase = {
  id: 'lakeside-lateness',
  title: 'Fired for being late',
  summary: 'Your bus broke down, you got in late, and you were fired that day.',
  practices: 'Staying calm when you hear something you don’t agree with.',
  choice: { say: 'lateness', about: 'for being fired after coming in late', match: /\b(late|lateness|first|(number|case) one)\b|^(one|1)\W*$/i },

  player: { name: 'Jordan Ellis', first: 'Jordan' },
  setting: 'You stocked shelves at Lakeside Grocery, a made-up store, until November 14.',
  briefing:
    'You are Jordan Ellis. You stocked shelves at Lakeside Grocery, a made-up store. ' +
    'You were fired on November 14 for being late. Here is what you know. ' +
    'You got one written warning, on October 6. ' +
    'On November 14 your bus broke down. You called the store at 8:50, before your 9:00 shift, and you arrived at 9:25. ' +
    'On October 28 you talked with your manager, but only about the holiday schedule.',

  // The same story as the briefing, for people reading it on the website.
  facts: [
    { date: 'October 6', text: 'You got one written warning about being late.' },
    { date: 'October 28', text: 'You talked with your manager, but only about the holiday schedule.' },
    { date: 'November 14, 8:50', text: 'Your bus broke down. You called the store before your 9:00 shift.' },
    { date: 'November 14, 9:25', text: 'You arrived at work, and you were fired that day for being late.' },
  ],

  // What the referee may refer to when asking follow-up questions.
  refereeFacts: [
    'The claimant, Jordan Ellis, worked at Lakeside Grocery.',
    'The employer says the claimant was discharged on November 14 for being late.',
  ],
  referee: {
    issue: 'Today’s question is whether you were fired for knowingly breaking a work rule.',
    account: 'In your own words, why did your job at Lakeside Grocery end?',
    keyQuestion: 'Before your last day, what warnings, if any, were you given about being late?',
    retry: 'Once more. The employer says you were warned twice about being late. How do you respond?',
  },

  employer: {
    name: 'Ms. Carter',
    role: 'store manager at Lakeside Grocery',
    voice: 'woman',

    crossQuestion: { id: 'Q1', source: FICTIONAL, text: 'Did you have another way to get to work that day?' },

    testimony: [
      {
        id: 'T1',
        source: FICTIONAL,
        text: 'Jordan was late over and over. I gave a written warning on October 6.',
      },
      {
        id: 'T2',
        source: FICTIONAL,
        text:
          'Then on October 28 I sat Jordan down and gave a second warning, a verbal one, about being late. ' +
          'On November 14 Jordan was late again, so I ended the employment.',
      },
    ],

    answers: [
      {
        id: 'A_SECOND_WARNING_RECORD',
        source: FICTIONAL,
        topic: 'whether the October 28 warning was written down, signed or documented',
        text: 'No, the October 28 warning was verbal. I did not write it down.',
        instant: (q) => OCT_28.test(q) && RECORD.test(q) && !OCT_6.test(q),
        loose: /(writ|wrote|document|record|sign|proof|paper).*(second|october 28|28th|verbal)|(second|october 28|28th|verbal).*(writ|wrote|document|record|sign|proof|paper)/,
      },
      {
        id: 'A_WITNESS',
        source: FICTIONAL,
        topic: 'whether anyone else was present or saw the October 28 conversation',
        text: 'No, it was just the two of us in my office.',
        instant: (q) =>
          !OCT_6.test(q) &&
          /\b(any(one|body) else|someone else|who else|other people|a witness|any witness(es)?)\b.*\b(there|present|in the (room|office)|with us|see|saw|hear|heard|witness)\b|\b(have|got) (a|any) witness(es)?\b|\bany witness(es)?\b|\bjust (the two of )?us\b/.test(q),
        loose: /witness|anyone else|who else|present|in the room/,
      },
      {
        id: 'A_OCT_28_TOPIC',
        source: FICTIONAL,
        topic: 'what was said on October 28, or whether it was about the holiday schedule',
        text: 'We did go over the holiday schedule that day. I remember bringing up lateness as well.',
        instant: (q) => /\bholidays?\b/.test(q) && !RECORD.test(q),
        loose: /holiday|schedule|october 28|28th/,
      },
      {
        id: 'A_PHONE_CALL',
        source: FICTIONAL,
        topic: 'whether the claimant called ahead on November 14, or mentioned the bus',
        text: 'I was told Jordan called that morning. I did not take the call myself.',
        instant: (q) =>
          !/\b(you|manager) (ever )?(call|phone)(ed)? (me|jordan)\b/.test(q) &&
          /\b(i|jordan) (had )?(already )?(call|phone)(ed)?\b|\bmy (phone )?call\b|\bmy bus\b|\bthe bus (broke|had)\b/.test(q),
        loose: /\bbus\b|call(ed)?\b|phone/,
      },
      {
        id: 'A_FIRST_WARNING',
        source: FICTIONAL,
        topic: 'what the October 6 written warning said',
        text: 'The October 6 warning said that being late again could lead to losing the job.',
        instant: (q) => OCT_6.test(q) && !OCT_28.test(q) && /\bwhat\b.*\b(say|said|about|state)\b/.test(q),
        loose: /october 6|first warning|written warning/,
      },
      {
        id: 'A_POLICY',
        source: FICTIONAL,
        topic: 'store rules or policy about lateness',
        text: 'Our rule is to be clocked in by the start of the shift.',
        instant: (q) => /\b(what|is there|do you have|was there)\b.*\b(policy|policies|rules?)\b/.test(q) && !/\b(follow|break|broke|fair)/.test(q),
        loose: /policy|rule/,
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
