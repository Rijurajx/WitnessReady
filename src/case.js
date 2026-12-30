// A fully fictional case. Every word the employer can say is written here.
//
// `source` labels where an employer line comes from. The provenance guard
// refuses to speak any line without a valid label.

const FICTIONAL = 'fictional_case';

export const latenessCase = {
  id: 'lakeside-lateness',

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

  employer: {
    name: 'Ms. Carter',
    role: 'store manager at Lakeside Grocery',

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

    // The only answers the witness can give when the caller asks a question.
    answers: [
      {
        id: 'A_SECOND_WARNING_RECORD',
        source: FICTIONAL,
        topic: 'whether the October 28 warning was written down, signed or documented',
        text: 'No, the October 28 warning was verbal. I did not write it down.',
      },
      {
        id: 'A_OCT_28_TOPIC',
        source: FICTIONAL,
        topic: 'what was said on October 28, or whether it was about the holiday schedule',
        text: 'We did go over the holiday schedule that day. I remember bringing up lateness as well.',
      },
      {
        id: 'A_WITNESS',
        source: FICTIONAL,
        topic: 'whether anyone else was present or saw the October 28 conversation',
        text: 'No, it was just the two of us in my office.',
      },
      {
        id: 'A_PHONE_CALL',
        source: FICTIONAL,
        topic: 'whether the claimant called ahead on November 14, or mentioned the bus',
        text: 'I was told Jordan called that morning. I did not take the call myself.',
      },
      {
        id: 'A_FIRST_WARNING',
        source: FICTIONAL,
        topic: 'what the October 6 written warning said',
        text: 'The October 6 warning said that being late again could lead to losing the job.',
      },
      {
        id: 'A_POLICY',
        source: FICTIONAL,
        topic: 'store rules or policy about lateness',
        text: 'Our rule is to be clocked in by the start of the shift.',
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
