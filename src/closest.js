// Finds which approved answer fits a question, without AI, for cases people write.
// It decides every answer in a case marked as real, and steps in when Gemini is slow.

const COMMON = new Set(
  ('a about after again all also am an and any anybody anyone anything are as at be because been before being but by can could date day did do does doing else even ever exactly for from get ' +
    'got had has have he her here him his how i if in into is it its just like many may me meant mean more much my myself no not now of ok okay on one or our out over please really right said say says ' +
    'she should so some something still such supposed sure than that the their them then there these they thing this those time times to too um until up us very was we well were what when where ' +
    'whether which who whose why will with worker would you your yourself').split(' '),
);

// Word forms and everyday synonyms, so "told" finds "tell" and "let me go" finds "fired".
const PHRASES = [
  [/\blet (me|the worker|them|us) go\b|\b(laid|lay) (me |the worker )?off\b|\bgot rid of\b/g, ' fire '],
  [/\blast day\b|\bwalked out\b|\bstop(ped)? (coming|showing up)( in)?\b/g, ' leave '],
  [/\b(did not|didn't|never|not) (show(ed)? up|come in|came in|turn(ed)? up)\b|\bno[- ]?shows?\b/g, ' miss '],
];
const SAME = {
  fire: 'fired terminated terminate discharged dismissed sacked',
  leave: 'left quit quitting resign resigned',
  tell: 'told warn warned warning warnings remind reminded',
  miss: 'absent absence',
  keep: 'kept store stored',
  pay: 'paid money paycheck',
  give: 'gave given',
  write: 'wrote written writing',
  see: 'saw seen',
  send: 'sent',
  get: 'received',
  wear: 'wore worn',
  steal: 'stole stolen theft',
  break: 'broke broken',
  late: 'lateness tardy',
  refuse: 'refused',
  promise: 'agree agreed agreement',
  call: 'phone phoned rang',
  drive: 'drove driven',
  take: 'took taken',
};
const ROOT = new Map(Object.entries(SAME).flatMap(([root, forms]) => [root, ...forms.split(' ')].map((form) => [form, root])));
const shorten = (word) => word.replace(/(?<=[a-z]{3})(ies|ing|ed|es|s|e)$/, '').replace(/([b-df-hj-km-np-rtv-z])\1$/, '$1');
const root = (word) => shorten(ROOT.get(word) ?? ROOT.get(word.replace(/(ed|s)$/, '')) ?? word);

const tidy = (text) => PHRASES.reduce((t, [phrase, word]) => t.replace(phrase, word), text.toLowerCase().replace(/[’‘]/g, "'"));
const words = (text) => new Set((tidy(text).replace(/'\w+/g, '').match(/[a-z]+|\d+/g) ?? []).filter((w) => !COMMON.has(w)).map(root));

const ASKS = /\?|\b(who|whose|whats?|when|where|why|how|which)\b|^(so |and |but |then |okay |ok |um )*(did|do|does|was|were|is|are|have|has|had|can|could|would|wasn|weren|didn|isn)/;
const MONTH = 'january|february|march|april|june|july|august|september|october|november|december|(?:mon|tues|wednes|thurs|fri|satur|sun)day';
const KINDS = [
  // [the question asks for this, a statement that gives it, what it is worth, what a statement without it loses]
  [/(^|so |and |but |, ?)when\b|\b(what|which) (day|date|month|time)\b|\bhow long ago\b/, new RegExp(`\\b(${MONTH})\\b|\\bmay \\d|\\d(am|pm|:\\d)|\\d/\\d`), 0.75, 0.5],
  [/\bhow (many|often)\b/, new RegExp(`\\b(once|twice|one|two|three|four|five|six|second|third|times|(?<!(${MONTH}|may) )\\d+)\\b`), 0.75, 0.5],
  [/\bwhere\b/, /\b(in|at|by|near|next to|behind|outside|inside|on) the\b/, 0.5, 0.25],
  [/\bhow (much|old|far|big|long)\b/, /\$|\d/, 0.5, 1],
  [/\bwho\b/, /$^/, 0, 1], // a statement rarely says who, and a wrong person is worse than no answer
];

const TOPIC = 1.5; // the question is about something the writer filled in on purpose
const ENOUGH = 1;

/** `answers` come from buildOwnCase. Returns the id of the best one, or A_UNKNOWN if none is close. */
export function closestAnswer(question, answers) {
  const asked = tidy(question);
  if (!ASKS.test(asked)) return 'A_UNKNOWN';
  const wanted = words(question);
  const claims = answers.filter((a) => a.claim).map((a) => ({ id: a.id, text: tidy(a.text), known: words(a.text) }));
  // "I called you, did you see that?" is about the call, so what the caller told them comes first.
  const scored = answers.filter((a) => a.loose?.test(asked)).map(({ id }) => ({ id, score: id === 'A_TOLD' ? TOPIC + 0.1 : TOPIC }));
  for (const { id, text, known } of claims) {
    const shared = [...wanted].filter((word) => known.has(word));
    // A word found in several statements says less about which one is meant.
    let score = shared.reduce((sum, word) => sum + (claims.filter((c) => c.known.has(word)).length > 1 ? 0.6 : 1), 0);
    for (const [kind, gives, worth, loss] of KINDS) if (kind.test(asked)) score += gives.test(text) ? worth : -loss;
    // "What day was this?" has nothing to match, so the only statement with a date has to be the one.
    if (!wanted.size && KINDS[0][0].test(asked) && claims.filter((c) => KINDS[0][1].test(c.text)).length === 1) score += 0.5;
    scored.push({ id, score });
  }
  const best = scored.reduce((top, next) => (next.score > top.score ? next : top), { id: 'A_UNKNOWN', score: 0 });
  return best.score >= ENOUGH ? best.id : 'A_UNKNOWN';
}
