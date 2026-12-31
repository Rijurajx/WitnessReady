// Safety rules that code enforces, whatever the model returns.

import { NO_ANSWER } from './cases/shared.js';

export const SOURCES = ['document', 'reported_by_caller', 'generic_challenge', 'fictional_case', 'no_answer'];

/** Refuses any employer line that has no valid source label. */
export function assertEmployerLine(line) {
  if (!line?.text || !SOURCES.includes(line.source)) {
    throw new Error(`Blocked employer line without a valid source: ${line?.id ?? 'unknown'}`);
  }
  // Challenges with no source behind them may only ask, never claim.
  if (line.source === 'generic_challenge' && !/^[^.!?]+\?$/.test(line.text.trim())) {
    throw new Error(`Blocked generic challenge that is not a single question: ${line.id ?? 'unknown'}`);
  }
  if (line.source === 'no_answer' && line.text !== NO_ANSWER) {
    throw new Error(`Blocked an answer posing as no answer: ${line.id ?? 'unknown'}`);
  }
  return line;
}

const NUMBER_WORDS = {
  two: '2', twice: '2', second: '2', three: '3', third: '3', four: '4', five: '5', six: '6',
  seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12',
  thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16', seventeen: '17', eighteen: '18', nineteen: '19',
  hundred: '100', thousand: '1000',
};
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const TENS_PATTERN = new RegExp(`\\b(${Object.keys(TENS).join('|')})(?:[- ](one|two|three|four|five|six|seven|eight|nine))?\\b`, 'g');
const DATE_WORDS =
  /\b(january|february|march|april|may(?=\s+\d)|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g;

/** Dates, times and numbers mentioned in a piece of text. */
export function specifics(text) {
  const lower = text.toLowerCase().replace(TENS_PATTERN, (_, ten, unit) => String(TENS[ten] + (unit === 'one' ? 1 : Number(NUMBER_WORDS[unit] ?? 0))));
  const found = new Set(lower.match(DATE_WORDS) ?? []);
  for (const n of lower.match(/\d+(?::\d+)?/g) ?? []) found.add(n);
  for (const w of lower.match(/[a-z]+/g) ?? []) {
    if (Object.hasOwn(NUMBER_WORDS, w)) found.add(NUMBER_WORDS[w]);
  }
  return found;
}

const LEGAL_OR_PREDICTIVE =
  /\b(you (will|would|could|should|might|may) (probably |likely )?(win|lose)|chances?|odds|eligib\w*|entitled|misconduct|statute|case law|legal(ly)?|strong case|weak case)\b/i;

export function isLegalOrPredictive(text) {
  return LEGAL_OR_PREDICTIVE.test(text);
}

/**
 * A referee follow-up must be one short question that adds no date, time or
 * number the caller or the case has not already mentioned.
 */
export function isSafeFollowUp(question, allowedTexts) {
  const q = question?.trim() ?? '';
  if (!/^[^.!?]+\?$/.test(q) || q.length > 220 || isLegalOrPredictive(q)) return false;
  const allowed = specifics(allowedTexts.join(' '));
  return [...specifics(q)].every((s) => allowed.has(s));
}

/** Text without differences in case, spacing or quote marks. */
export const squash = (s) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

/** Feedback must quote the caller word for word and must not give legal advice. */
export function isSafeFeedback(item, callerStatements) {
  if (!item?.quote?.trim() || !item?.note?.trim()) return false;
  if (isLegalOrPredictive(item.note)) return false;
  // Notes may describe an answer. They may not hand the caller words to say.
  if (/["“”]|\b(say that|tell (them|the referee) that|you should (say|claim|deny))\b/i.test(item.note)) return false;
  const allowed = specifics(callerStatements.join(' '));
  if (![...specifics(item.note)].every((s) => allowed.has(s))) return false;
  return callerStatements.some((s) => squash(s).includes(squash(item.quote)));
}
