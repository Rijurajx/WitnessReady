// Everything the referee may ask as a follow-up, and everything the guide may say as feedback.
// The AI only picks from these lists, so each line is checked ahead of time and recorded with an acted voice.
//
// `use` tells the AI when a line fits. `fits(text)` is code that must agree, so a line can never assume something the caller did not say.
// `cue` marks the few lines the built-in rules may pick without AI, in the order they are listed.

const DATED = /\d|\b(january|february|march|april|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|yesterday)\b|\bin may\b/i;
const GUESS = /\b(i think|i guess|maybe|probably|not sure|i believe|kind of|might have)\b/i;
const TOLD = /(?<!\b(nobody|no one|none of them|never|not|n['’]t)( ever)? )\b(told me|said|says|asked me|yelled|texted me|called me)\b/i;
const HEARD = /(?<!\b(nobody|no one|none of them|never|not|n['’]t)( ever)? )\b(told me|i heard|someone said|they said|apparently)\b/i;
const FIRED = /\b(fired|let (me|us) go|terminated|laid (me )?off|sacked|dismissed)\b/i;
const LEFT = /\b(quit|left|leave|leaving|resign(ed)?|walked out|had to go)\b/i;
const REACHED_OUT = /\bi (also |then |even |had |just )?(called|texted|e-?mailed|messaged|told|asked|wrote|reported|complained)\b/i;
const UNKNOWN = /\b(i (do not|don['’]t|can['’]t|cannot|didn['’]t|did not) (really |quite )?(know|remember|recall)|not sure|no idea)\b/i;
const VAGUE_PERSON = /\b(he|she|they|them|him|her|someone|somebody|people)\b/i;
const HAPPENED_OVER_TIME = /\b(always|never|every|often|sometimes|kept|keep|again|used to|usually|all the time|constantly|cut|stopped)\b/i;
const CHANGE = /\b(cut|chang(e|ed|ing)|schedule|hours|pay|paid|moved|new|started|stopped|different)\b/i;
const count = (text) => text.trim().split(/\s+/).length;

export const FOLLOW_UPS = [
  { id: 'F_UNSURE', text: 'Which parts of that are you sure about, and which parts are you not sure about?', use: 'the caller guessed, or said "I think" or "maybe" about something important', fits: (t) => GUESS.test(t), cue: true },
  { id: 'F_WORDS', text: 'What exactly was said to you, as best you remember?', use: 'someone said something important to the caller, but the words are missing', fits: (t) => TOLD.test(t), cue: true },
  { id: 'F_WHEN', text: 'When did this happen, as best you remember?', use: 'there is no date, day or time at all', fits: (t) => !DATED.test(t), cue: true },
  { id: 'F_ORDER', text: 'What happened first, and what happened after that?', use: 'the order of events is unclear, or nothing else fits', cue: true },
  { id: 'F_EVENT', text: 'What was the one event that ended the job?', use: 'the answer was rambling or mixed many things together, and it is unclear why the job ended' },
  { id: 'F_LAST_DAY', text: 'What happened on your last day?', use: 'the reason is clear, but nothing was said about the last day itself' },
  { id: 'F_BEFORE', text: 'What was going on in the days before that?', use: 'only the last moment was described, with nothing about what led to it' },
  { id: 'F_NEXT', text: 'What did you do next?', use: 'the story stops partway, and what the caller did afterward is missing' },
  { id: 'F_REASON', text: 'What reason were you given, if any?', use: 'the caller was fired but did not say what reason was given', fits: (t) => FIRED.test(t) },
  { id: 'F_WHO_FIRED', text: 'Who told you that your job was over?', use: 'the caller was fired but did not say by whom', fits: (t) => FIRED.test(t) },
  { id: 'F_DECIDE', text: 'What made you decide to leave when you did?', use: 'the caller quit, but why it was at that moment is unclear', fits: (t) => LEFT.test(t) && !FIRED.test(t) },
  { id: 'F_NOTICE', text: 'How did you let them know you were leaving, if you did?', use: 'the caller quit, but did not say how the employer found out', fits: (t) => LEFT.test(t) && !FIRED.test(t) },
  { id: 'F_CONTACT', text: 'When did you contact them, and how?', use: 'the caller says they called, wrote to or told someone at work, but not when or how', fits: (t) => REACHED_OUT.test(t) },
  { id: 'F_YOU_SAID', text: 'What did you say in response?', use: 'someone spoke to the caller, and the caller’s reply is missing', fits: (t) => TOLD.test(t) },
  { id: 'F_WHO', text: 'Who else was involved in that?', use: 'the caller says "they" or "someone" and it is unclear who was involved', fits: (t) => VAGUE_PERSON.test(t) },
  { id: 'F_SAW', text: 'Did you see that yourself, or did you hear about it from someone else?', use: 'it is unclear whether the caller saw something or was told about it' },
  { id: 'F_KNOW', text: 'How do you know that?', use: 'the caller states what someone else thought, wanted or planned as if it were a fact' },
  { id: 'F_EXAMPLE', text: 'Can you describe one time when that happened?', use: 'a general complaint, such as being disliked or treated unfairly, with no example' },
  { id: 'F_OFTEN', text: 'How often did that happen?', use: 'something happened more than once, and how often is missing', fits: (t) => HAPPENED_OVER_TIME.test(t) },
  { id: 'F_LONG', text: 'How long did that go on?', use: 'a problem lasted for some time, and how long is missing', fits: (t) => HAPPENED_OVER_TIME.test(t) },
  { id: 'F_CHANGED', text: 'What was different at work from before?', use: 'hours, pay, duties or schedule changed, and how they changed is unclear', fits: (t) => CHANGE.test(t) },
  { id: 'F_USUAL', text: 'Was that usual at your job, or was it different that time?', use: 'the caller describes something that may have been normal practice at work' },
  { id: 'F_WHERE', text: 'Where were you when that happened?', use: 'one incident is described, and the place matters but is missing' },
  { id: 'F_DOING', text: 'What were you doing at that moment?', use: 'one incident is described, and what the caller was doing is missing' },
];

/** The follow-ups that make sense after what the caller said. There is always at least one. */
export const followUpsFor = (text) => FOLLOW_UPS.filter(({ fits }) => !fits || fits(text));

// `fits(quote, statement, howMany)` gets the caller's quoted words, the whole statement, and how many statements there were.
export const NOTES = [
  { id: 'N_GUESS', text: 'That sounded like a guess. Make it clear which parts you know and which you do not.', use: 'the quote is a guess about a fact', fits: (q) => GUESS.test(q) },
  { id: 'N_HEARD', text: 'That was something you heard from another person. Separate it from what you saw or did yourself.', use: 'the quote reports what the caller was told by someone', fits: (q) => HEARD.test(q) },
  { id: 'N_LONG', text: 'That answer was long. Try giving the main point first, then the details.', use: 'the statement is very long', fits: (q, s) => count(s) > 60 },
  { id: 'N_NO_DATE', text: 'You did not say when that happened. Dates help a listener follow the order of events.', use: 'the quote describes an event, and the statement has no date or time', fits: (q, s) => !DATED.test(s) },
  { id: 'N_DATE', text: 'You were specific about when that happened, which made it easy to follow.', use: 'strength: the quote has a date or time', fits: (q, s) => DATED.test(q) && !overlapsGuess(q, s) },
  { id: 'N_DIRECT', text: 'You answered the question first, and then gave the reason. That was easy to follow.', use: 'strength: the answer comes first, with a reason after it', fits: (q, s) => count(s) >= 6 },
  { id: 'N_FIRSTHAND', text: 'You described something you did or saw yourself, and that came across clearly.', use: 'strength: the quote is a clear firsthand action, such as "I called"', fits: (q, s) => /\bI\b/i.test(q) && !GUESS.test(q) && !HEARD.test(q) && !overlapsGuess(q, s) },
  { id: 'N_ORDER', text: 'You told that in the order it happened, so it was easy to follow.', use: 'strength: several events, told in order', fits: (q, s) => count(s) >= 10 },
  { id: 'N_HONEST', text: 'You were open about what you do not know or remember. That is fine to say.', use: 'strength: the caller honestly says they do not know or remember', fits: (q) => UNKNOWN.test(q) },
  { id: 'N_VAGUE', text: 'That part was general. One specific example would make it easier to picture.', use: 'the quote is vague, such as "stuff happened"' },
  { id: 'N_JUMPED', text: 'That answer moved back and forth in time. Telling it from start to finish would be easier to follow.', use: 'events in the statement are out of order', fits: (q, s) => count(s) >= 15 },
  { id: 'N_BACKGROUND', text: 'The answer came after some background. Try answering the question first, then adding details.', use: 'the answer to the question comes late in the statement', fits: (q, s) => count(s) >= 20 },
  { id: 'N_WHO', text: 'It was not clear who you meant there. Naming each person’s job, such as manager or coworker, makes it easier to follow.', use: 'the quote says "he", "she", "they" or "someone" and it is unclear who', fits: (q) => VAGUE_PERSON.test(q) },
  { id: 'N_MOTIVE', text: 'That was about what someone else was thinking. Separate it from what they actually said or did.', use: 'the quote claims to know another person’s thoughts or motives', fits: (q) => VAGUE_PERSON.test(q) || /\b(manager|boss|supervisor|employer|company|carter|doyle|grant|morgan)\b/i.test(q) },
  { id: 'N_PERSON', text: 'That described the other person more than what happened. The events themselves are easier to follow.', use: 'the quote insults or judges a person, such as calling them a liar' },
  { id: 'N_DIFFERENT', text: 'This sounded different from something else you said. It could be a transcription error, so check that both parts are what you meant.', use: 'the quote seems to conflict with another statement', fits: (q, s, howMany) => howMany > 1 },
  { id: 'N_MISSED', text: 'That did not quite answer the question. Listen for what is being asked, and start there.', use: 'the statement does not answer what its topic asks' },
];

// A clear guess is a date, time or amount with doubt right next to it, such as "I think I got in around 9:25".
// Opinions ("I think that's unfair") and honest gaps ("I don't remember") are not guesses.
const DOUBT = /\b(i think|i guess|i believe|i suppose|maybe|probably|possibly|might have|must have been|if i remember (right|correctly)|i['’]?m not (really |totally |completely )?sure)\b/gi;
const AMOUNT = '\\d[\\d:,.]*|january|february|march|april|june|july|august|september|october|november|december|(?:mon|tues|wednes|thurs|fri|satur|sun)day|yesterday|once|twice|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|noon|midnight';
const REST = `(?:[\\s]+(?:(?:or|to)[\\s]+(?:${AMOUNT})|${AMOUNT}|\\d+(?:st|nd|rd|th)|times?|minutes?|hours?|days?|weeks?|months?|am|pm|a\\.m|p\\.m|o['’]clock)(?![\\w]))*`; // "10" in "September 10", "or three times"
const NEAR_AFTER = new RegExp(`^(?:[\\s,]+(?!(?:because|but|so|then|unfair|wrong)\\b)[\\w'’$-]+){0,7}?[\\s,]+\\$?(?:${AMOUNT}|may \\d+)(?:am|pm|st|nd|rd|th)?(?![\\w])${REST}`, 'i');
const NEAR_BEFORE = new RegExp(`(?:\\b[\\w'’$-]+[\\s]+){0,5}\\$?\\b(?:${AMOUNT}|may \\d+)(?:[\\s]+(?!(?:because|but|and|so)\\b)[\\w'’$-]+){0,2},?[\\s]+$`, 'i');

/** Where a clear guess is in the text, as [start, end], or null. */
function guessIn(text) {
  for (const { index, 0: doubt } of text.matchAll(DOUBT)) {
    if (/\b(do|did|does|would|don['’]?t|didn['’]?t) (you )?$/i.test(text.slice(0, index))) continue; // "do you think"
    const end = index + doubt.length;
    const after = text.slice(end).split(/[.?!](?:\s|$)/)[0].match(NEAR_AFTER);
    if (after) return [index, end + after[0].length];
    const before = text.slice(0, index).match(NEAR_BEFORE);
    // "On May 3 I think they were wrong" is an opinion, so the doubt has to end the thought.
    if (before && /^\s*([.,?!]|but\b|and\b|$)/i.test(text.slice(end))) return [before.index, end];
  }
  return null;
}

/** The caller's words when they guess at a date, time or amount, or null. */
export function clearGuess(text) {
  const at = guessIn(text);
  return at && text.slice(...at).trim().replace(/[.,]+$/, '');
}

function overlapsGuess(quote, statement) {
  const at = guessIn(statement);
  const start = statement.toLowerCase().indexOf(quote.toLowerCase());
  return Boolean(at) && start >= 0 && start < at[1] && start + quote.length > at[0];
}

const squash = (text) => text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();

/** Turns a picked { quote, note_id } into { quote, note }, or null if the words were not said or the note does not fit them. */
export function remarkFor({ quote, note_id: id } = {}, statements) {
  const note = NOTES.find((n) => n.id === id);
  const said = quote?.trim() && statements.find((text) => squash(text).includes(squash(quote)));
  if (!note || !said) return null;
  return !note.fits || note.fits(quote, said, statements.length) ? { quote: quote.trim(), note: note.text } : null;
}
