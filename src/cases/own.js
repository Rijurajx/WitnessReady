import { NO_ANSWER } from './shared.js';

// A case someone described and approved on the website. The server and the pages build it from the same approved draft:
// { real, ended, role, voice, facts: [{ date, text }], claims: [text], answers: { written, seen, rule, told } }

const REPORTED = 'reported_by_caller';

/** What people most often ask a witness. The person writing the case fills in the replies they expect. */
export const QUESTIONS = {
  written: {
    ask: 'Is any of that in writing?',
    topic: 'whether anything was written down, signed, sent or documented',
    loose: /\b(writ(e|ten|ing)|wrote|document(s|ed)?|records?|recorded|sign(ed)?|proof|paper(work)?|evidence|e-?mail(ed)?|text(ed)?)\b/,
  },
  seen: {
    ask: 'Did you see it yourself? Was anyone else there?',
    topic: 'whether the witness saw it personally, how the witness knows, or who else was there',
    loose: /\b(see|saw|seen|there|present|witness(es)?|else|heard?|how do you know|who told)\b/,
  },
  rule: {
    ask: 'What exactly was the rule, or the agreement?',
    topic: 'what the rule, policy, schedule or agreement was',
    loose: /\b(rules?|polic(y|ies)|handbook|agree(d|ment)?|allowed|supposed to)\b/,
  },
  told: {
    ask: 'Did I tell you about the problem?',
    topic: 'whether the worker reported a problem, called, asked for help or explained',
    loose: /\b(i|we) (had |already |ever )*(tell|told|call(ed)?|ask(ed)?|report(ed)?|explain(ed)?|complain(ed)?|let)\b/,
  },
};

const BY_ENDING = {
  fired: {
    issue: 'Today’s question is whether you were fired for knowingly breaking a work rule.',
    account: 'In your own words, why did your job end?',
    keyQuestion: 'Before your last day, what warnings or instructions, if any, were you given?',
    crossQuestion: 'Did anyone talk to you about this before your last day?',
    fact: 'The employer says the claimant was discharged.',
  },
  quit: {
    issue: 'Today’s question is whether you had a good reason to quit, one that came from your employer.',
    account: 'In your own words, why did you leave your job?',
    keyQuestion: 'Before you left, what, if anything, did you do to try to fix the problem?',
    crossQuestion: 'Did you talk to anyone at work about the problem before you left?',
    fact: 'The employer says the claimant quit.',
  },
};

const COMMON = new Set('a about after again all also an and any are as at be because been before but by did do does for from had has have he her him his how i in is it its me my no not of on or our she so that the their them then there they this to up us was we were what when where which who why will with worker you your'.split(' '));
const keywords = (text) => new Set((text.toLowerCase().match(/[a-z]+|\d+/g) ?? []).filter((w) => !COMMON.has(w)));

/** Matches a question that shares at least two telling words with a statement. */
const about = (claim) => {
  const known = keywords(claim);
  return { test: (question) => [...keywords(question)].filter((w) => known.has(w)).length >= 2 };
};

const sentence = (text) => (/[.!?]$/.test(text) ? text : `${text}.`);

export function buildOwnCase({ real, ended, role, voice, facts, claims, answers }) {
  const { crossQuestion, fact, ...referee } = BY_ENDING[ended];
  return {
    id: 'own',
    own: true,
    real,
    title: 'Your own case',
    player: { name: 'yourself', first: 'the worker' },
    setting: `This is the case you wrote and approved. In it, you ${ended === 'quit' ? 'quit your job' : 'were fired'}.`,
    briefing: `Here is the case you approved. ${facts.map(({ date, text }) => (date ? `${date}. ${sentence(text)}` : sentence(text))).join(' ')}`,
    facts,
    refereeFacts: [fact],
    referee: { ...referee, retry: 'Once more. You have heard what the employer says. How do you respond?' },
    employer: {
      name: voice === 'man' ? 'Mr. Morgan' : 'Ms. Morgan', // a stand-in, so nobody has to use a real name
      role,
      voice,
      crossQuestion: { id: 'Q1', source: 'generic_challenge', text: crossQuestion },
      testimony: claims.map((text, i) => ({ id: `T${i + 1}`, source: REPORTED, text: sentence(text) })),
      answers: [
        ...Object.entries(QUESTIONS)
          .filter(([key]) => answers[key])
          .map(([key, { topic, loose }]) => ({ id: `A_${key.toUpperCase()}`, source: REPORTED, topic, text: sentence(answers[key]), loose })),
        ...claims.map((text, i) => ({ id: `A_CLAIM_${i + 1}`, source: REPORTED, topic: 'a question this statement directly answers', text: sentence(text), loose: about(text) })),
        { id: 'A_UNKNOWN', source: 'no_answer', topic: 'anything not covered by the other answers', text: NO_ANSWER },
      ],
    },
  };
}
