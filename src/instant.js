// Instant answers to common questions for the employer's witness.
// Returns an answer id only when exactly one topic clearly matches. Otherwise returns null and Gemini decides.

const ASKS = /\?|^(so |and |but |then |okay |ok )?(did|do|does|was|were|wasn't|weren't|didn't|isn't|is|are|have|has|had|can|could|who|what|when|where|why|how|which)\b/;
const OCT_28 = /\b(october (the )?(28(th)?|twenty[- ]eighth?)|28th|twenty[- ]eighth|second (warning|one)|verbal)\b/;
const OCT_6 = /\b(october (the )?(6(th)?|six(th)?)|6th|first (warning|one|written)|written warning)\b/;
const RECORD = /\b(writ(e|ten|ing)|wrote|document(s|ed|ation)?|records?|recorded|sign(ed)?|proof|paper(work)?|evidence)\b/;

const TOPICS = {
  A_SECOND_WARNING_RECORD: (q) => OCT_28.test(q) && RECORD.test(q) && !OCT_6.test(q),
  A_WITNESS: (q) =>
    !OCT_6.test(q) &&
    /\b(any(one|body) else|someone else|who else|other people|a witness|any witness(es)?)\b.*\b(there|present|in the (room|office)|with us|see|saw|hear|heard|witness)\b|\b(have|got) (a|any) witness(es)?\b|\bany witness(es)?\b|\bjust (the two of )?us\b/.test(q),
  A_OCT_28_TOPIC: (q) => /\bholidays?\b/.test(q) && !RECORD.test(q),
  A_PHONE_CALL: (q) =>
    !/\b(you|manager) (ever )?(call|phone)(ed)? (me|jordan)\b/.test(q) &&
    /\b(i|jordan) (had )?(already )?(call|phone)(ed)?\b|\bmy (phone )?call\b|\bmy bus\b|\bthe bus (broke|had)\b/.test(q),
  A_FIRST_WARNING: (q) => OCT_6.test(q) && !OCT_28.test(q) && /\bwhat\b.*\b(say|said|about|state)\b/.test(q),
  A_POLICY: (q) => /\b(what|is there|do you have|was there)\b.*\b(policy|policies|rules?)\b/.test(q) && !/\b(follow|break|broke|fair)/.test(q),
};

export function instantAnswer(question) {
  const q = question.toLowerCase().replace(/[’‘]/g, "'").trim();
  if (!ASKS.test(q) || q.split(/\s+/).length > 30) return null;
  const matches = Object.keys(TOPICS).filter((id) => TOPICS[id](q));
  return matches.length === 1 ? matches[0] : null;
}
