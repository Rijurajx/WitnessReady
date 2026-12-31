// Instant answers to common questions for the employer's witness.
// Returns an answer id only when exactly one topic clearly matches. Otherwise returns null and Gemini decides.

const ASKS = /\?|^(so |and |but |then |okay |ok )?(did|do|does|was|were|wasn't|weren't|didn't|isn't|is|are|have|has|had|can|could|who|whose|what|when|where|why|how|which)\b/;

const tidy = (text) => text.toLowerCase().replace(/[’‘]/g, "'").trim();

export const isQuestion = (text) => ASKS.test(tidy(text));

/** `answers` are the witness's written answers, from the case file. */
export function instantAnswer(question, answers) {
  const q = tidy(question);
  if (!ASKS.test(q) || q.split(/\s+/).length > 30) return null;
  const matches = answers.filter((answer) => answer.instant?.(q));
  return matches.length === 1 ? matches[0].id : null;
}
