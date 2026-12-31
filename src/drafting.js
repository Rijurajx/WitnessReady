// Turns someone's description into a draft case. The person then checks, edits and approves every line.
import { z } from 'zod';
import { specifics, squash } from './guards.js';

export const LIMITS = { facts: 12, claims: 5, line: 300 };

const PRIVATE = [
  [/\b\d{3}[- ]?\d{2}[- ]?\d{4}\b/, 'a Social Security or ID number'],
  [/[^\s@]+@[^\s@]+\.[a-z]{2,}/i, 'an email address'],
  [/(\+?1[-. ]?)?\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/, 'a phone number'],
  [/\b\d{7,}\b/, 'an ID or phone number'],
];
const withoutPrivate = (schema) =>
  schema.superRefine((text, context) => {
    const found = PRIVATE.find(([pattern]) => pattern.test(text));
    if (found) context.addIssue({ code: 'custom', message: `This looks like it has ${found[1]} in it. Please take that out.` });
  });
const words = (max, missing) => withoutPrivate(z.string().trim().min(1, missing).max(max, `Use ${max.toLocaleString('en-US')} characters or fewer.`));
const optional = (max) => withoutPrivate(z.string().trim().max(max, `Use ${max} characters or fewer.`)).default('');

const basics = {
  real: z.boolean({ error: 'Choose one.' }),
  ended: z.enum(['fired', 'quit'], { error: 'Choose one.' }),
  role: words(60, 'Add their role, such as store manager.'),
  voice: z.enum(['woman', 'man'], { error: 'Choose one.' }),
};

export const Description = z.object({
  ...basics,
  happened: words(3_000, 'Describe what happened.'),
  employerSays: words(2_000, 'Add what the employer says, or what you expect them to say.'),
});

export const Approved = z.object({
  ...basics,
  facts: z.array(z.object({ date: optional(40), text: words(LIMITS.line, 'Fill this in or remove it.') })).min(1, 'Keep at least one fact.').max(LIMITS.facts, `Keep to ${LIMITS.facts} facts.`),
  claims: z.array(words(LIMITS.line, 'Fill this in or remove it.')).min(1, 'Keep at least one line for the employer.').max(LIMITS.claims, `Keep to ${LIMITS.claims} lines.`),
  answers: z.object({ written: optional(LIMITS.line), seen: optional(LIMITS.line), rule: optional(LIMITS.line), told: optional(LIMITS.line) }),
});

const MONTH = '(january|february|march|april|may|june|july|august|september|october|november|december)';
const DATE = new RegExp(`\\b${MONTH} \\d{1,2}(st|nd|rd|th)?\\b|\\b(last )?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\\b|\\b(in|since|until) ${MONTH}\\b`, 'i');
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** Cuts text into sentences short enough for one line each. */
function sentences(text) {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .flatMap((s) => (s.length > LIMITS.line ? s.match(new RegExp(`.{1,${LIMITS.line - 1}}(\\s|$)`, 'g')) ?? [s.slice(0, LIMITS.line)] : [s]))
    .map((s) => s.trim())
    .filter((s) => /\w/.test(s));
}

const SAYS = /^(and |also |then )?(they|he|she|my \w+|the \w+( \w+)?) (also )?(will |would |is going to |are going to |might )?(says?|said|states?|claims?|claimed|thinks?|argues?)( to me)?,? (that )?/i;
/** "The employer says the worker was late" becomes "The worker was late". */
const spoken = (text) => capital(text.replace(SAYS, ''));

/** Puts "They say I was late" the way the employer would: "The worker was late". The person can correct it. */
const asEmployer = (text) =>
  capital(
    spoken(text)
      .replace(/\bI(?:'|’)m\b|\bI am\b/g, 'the worker is')
      .replace(/\bI(?:'|’)ve\b|\bI have\b/g, 'the worker has')
      .replace(/\bI don(?:'|’)t\b/g, 'the worker doesn’t')
      .replace(/\bI\b|\b(me|myself)\b/g, 'the worker')
      .replace(/\bmy\b/gi, 'their'),
  );

/** A draft made without AI: the person's own sentences, sorted into place. */
export function plainDraft({ happened, employerSays }) {
  return {
    facts: sentences(happened).slice(0, LIMITS.facts).map((text) => ({ date: capital(text.match(DATE)?.[0].replace(/^(in|since|until) /i, '') ?? ''), text, quote: '' })),
    claims: sentences(employerSays).slice(0, LIMITS.claims).map((text) => ({ text: asEmployer(text).slice(0, LIMITS.line), quote: text })),
  };
}

const adds = (text, source) => [...specifics(text)].some((s) => !specifics(source).has(s));

/**
 * Keeps a drafted line only if it quotes the person's exact words. If it adds a date or number, their own words replace it.
 */
function ground({ date = '', text, quote }, source, inTheirWords) {
  if (quote.trim().split(/\s+/).length < 2 || !squash(source).includes(squash(quote))) return null;
  const kept = { date: date.length > 40 || adds(date, source) ? '' : date.trim(), text: text.trim(), quote: quote.trim() };
  if (!kept.text || kept.text.length > LIMITS.line || adds(kept.text, source)) kept.text = inTheirWords(kept.quote).slice(0, LIMITS.line);
  return kept;
}

/** Drops or corrects drafted lines the description doesn't support. Employer lines may rest only on what the person says the employer says. */
export function checkDraft(draft, { happened, employerSays }) {
  return {
    facts: draft.facts.map((fact) => ground(fact, happened, capital)).filter(Boolean).slice(0, LIMITS.facts),
    claims: draft.claims.map((claim) => ground({ ...claim, text: spoken(claim.text) }, employerSays, asEmployer)).filter(Boolean).map(({ text, quote }) => ({ text, quote })).slice(0, LIMITS.claims),
  };
}

/** Real cases never reach the AI. Otherwise AI drafts, and the plain version fills in for anything it gets wrong. */
export async function draftCase(input, model, log = () => {}) {
  const plain = plainDraft(input);
  if (input.real || !model.draftCase) return { ...plain, by: 'rules' };
  try {
    const { facts, claims } = checkDraft(await model.draftCase(input), input);
    return { facts: facts.length ? facts : plain.facts, claims: claims.length ? claims : plain.claims, by: facts.length || claims.length ? 'ai' : 'rules' };
  } catch (error) {
    log('fallback', 'draft', error.status ?? error.name);
    return { ...plain, by: 'rules' };
  }
}
