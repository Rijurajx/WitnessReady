import { assertEmployerLine, isSafeFeedback, isSafeFollowUp } from './guards.js';
import { instantAnswer } from './instant.js';
import { OfflineModel } from './model.js';

const backup = new OfflineModel(); // keyword rules, used when the model is slow or fails

const YES = /^(yes|yeah|yep|yup|sure|ok|okay|ready|i do|i swear|i affirm|i agree|go ahead|let'?s (go|start|begin))\b/i;
const NO = /^(no|nope|nah|not (now|really|yet)|i don'?t|i do not|none|nothing)\b/i;
const NEGATED = /\b(not|don'?t|won'?t|can'?t)\b/i;
const STOP = /^(please )?(stop|quit|exit|goodbye|bye|end (the )?(practice|call|hearing))( please)?[.!, ]*$/i;
const FILLER = /^((um+|uh+|er+|well|oh|hello|hi)[,.]? +)+/i; // speech transcripts often start with these
const REPEAT = /\b(repeat (that|the question|it)|say (that|it) again|what was the question|come again)\b|^(please )?(repeat|pardon|sorry|what)( please)?[.!? ]*$/i;

const FALLBACK_FOLLOW_UP = 'What happened first, and what happened after that?';

/**
 * Runs one practice hearing. Code owns the stages; the model only suggests a
 * follow-up question, picks a pre-written employer answer, and drafts feedback.
 *
 * start() and hear(text) return the lines to speak: { speaker, text, source? }.
 * An empty string passed to hear() means the caller stayed silent.
 */
export class Hearing {
  #case;
  #model;
  #onFallback;
  #statements = []; // the caller's testimony, word for word
  #interruptions = 0;
  #retried = false;
  #last = [];
  #draft = null; // feedback being prepared while the caller asks their question

  stage = 'consent';

  constructor({ caseFile, model, onFallback = () => {} }) {
    this.#case = caseFile;
    this.#model = model;
    this.#onFallback = onFallback;
  }

  get done() {
    return this.stage === 'done';
  }

  /** A copy, for tests and the live view. Empty once the session ends. */
  get statements() {
    return this.#statements.map((s) => ({ ...s }));
  }

  start() {
    return this.#say([
      guide(
        'Welcome to hearing practice. I am an AI, not a lawyer, and this is not the state or a real hearing. ' +
          'The case is made up, so please do not share personal details. ' +
          'You can say repeat or stop at any time. Would you like to begin?',
      ),
    ]);
  }

  async hear(raw) {
    const text = raw.trim().replace(FILLER, '');
    if (this.done) return [];
    if (isStop(text)) return this.#finish('Okay, stopping here. This app has cleared your answers. Goodbye.');

    const listening = this.stage === 'employer_testimony';
    if (!listening && REPEAT.test(text) && text.length < 60) return this.#last;
    if (!listening && !text) return [guide('Take your time. I am still here.'), ...this.#last.slice(-1)];

    return this.#say(await this.#stages[this.stage](text));
  }

  #stages = {
    consent: (text) => {
      if (saysNo(text)) return this.#finish('No problem. Goodbye.');
      if (!saysYes(text)) return [guide('Please say yes to begin, or stop to end.')];
      this.stage = 'briefing';
      return [guide(this.#case.briefing), guide('Say ready when you want the hearing to start, or repeat to hear that again.')];
    },

    briefing: (text) => {
      if (!saysYes(text)) return [guide('Say ready to start, or repeat to hear the facts again.')];
      this.stage = 'oath';
      const { name, role } = this.#case.employer;
      return [
        referee(
          `This is a practice hearing. I am the simulated referee. Also on the line is ${name}, ${role}. ` +
            'I will question you first, and then the employer. Please do not interrupt each other. ' +
            'For practice, do you swear or affirm that your testimony will be the truth?',
        ),
      ];
    },

    oath: (text) => {
      if (!saysYes(text)) return [referee('I need a yes or no. Do you swear or affirm to tell the truth?')];
      this.stage = 'account';
      return [referee('Thank you. In your own words, why did your job at Lakeside Grocery end?')];
    },

    account: async (text) => {
      this.#record('account', text);
      this.stage = 'follow_up';
      return [referee(await this.#followUp())];
    },

    follow_up: (text) => {
      this.#record('follow_up', text);
      this.stage = 'warnings';
      return [referee('Before your last day, what warnings, if any, were you given about being late?')];
    },

    warnings: (text) => {
      this.#record('warnings', text);
      this.stage = 'employer_testimony';
      return [
        referee(`Thank you. ${this.#case.employer.name}, please tell me why the employment ended.`),
        this.#employer(this.#case.employer.testimony[0]),
      ];
    },

    employer_testimony: (text) => {
      const lines = [];
      if (text) {
        this.#interruptions += 1;
        lines.push(referee('Please wait. You will have your turn to respond. Go ahead, ' + this.#case.employer.name + '.'));
      }
      this.stage = 'response';
      return [
        ...lines,
        ...this.#case.employer.testimony.slice(1).map((l) => this.#employer(l)),
        referee('Thank you. Now it is your turn. How do you respond to what you just heard?'),
      ];
    },

    response: (text) => {
      this.#record('response', text);
      this.#draft = this.#draftFeedback();
      this.stage = 'question';
      return [referee(`Do you have a question for ${this.#case.employer.name}? You may ask one.`)];
    },

    question: async (text) => {
      const lines = [];
      if (!saysNo(text)) {
        if (saysYes(text) && text.split(/\s+/).length <= 4) return [referee('Go ahead and ask your question.')];
        lines.push(this.#employer(await this.#employerAnswer(text)));
      }
      lines.push(referee('Thank you both. That ends the practice hearing.'));
      return [...lines, ...(await this.#feedback())];
    },

    retry: (text) => {
      if (!saysYes(text)) return this.#finish();
      this.#retried = true;
      this.stage = 'retry_answer';
      return [referee('Once more. The employer says you were warned twice about being late. How do you respond?')];
    },

    retry_answer: async (text) => {
      this.#statements = [];
      this.#interruptions = 0;
      this.#record('response', text);
      this.#draft = this.#draftFeedback();
      return this.#feedback();
    },
  };

  async #followUp() {
    const said = this.#statements.map((s) => s.text);
    const facts = this.#case.refereeFacts;
    const question = await this.#ask('follow-up', () => this.#model.followUp({ facts, statements: said }));
    if (question && isSafeFollowUp(question, [...facts, ...said])) return question.trim();
    if (question) this.#onFallback('follow-up', new Error('blocked by safety check'));
    return FALLBACK_FOLLOW_UP;
  }

  async #employerAnswer(question) {
    const { answers } = this.#case.employer;
    const id =
      instantAnswer(question) ??
      (await this.#ask('employer answer', () => this.#model.pickAnswer({ question, answers }))) ??
      (await backup.pickAnswer({ question }));
    return answers.find((a) => a.id === id) ?? answers.find((a) => a.id === 'A_UNKNOWN');
  }

  async #draftFeedback() {
    const statements = this.statements;
    const texts = statements.map((s) => s.text);
    const drafted =
      (await this.#ask('feedback', () => this.#model.feedback({ statements }))) ?? (await backup.feedback({ statements }));
    const safe = drafted.filter((item) => isSafeFeedback(item, texts));
    if (safe.length < drafted.length) this.#onFallback('feedback', new Error('blocked by safety check'));
    return safe;
  }

  async #feedback() {
    const safe = await this.#draft;

    const lines = [guide('I am the practice guide again. Here is how you came across.')];
    if (this.#interruptions) {
      lines.push(guide('You spoke while the employer was testifying. Try noting your point and waiting for your turn.'));
    }
    const room = this.#interruptions ? 1 : 2;
    for (const { quote, note } of safe.slice(0, room)) lines.push(guide(`You said: "${quote.trim()}" ${note.trim()}`));
    if (!safe.length) {
      lines.push(guide('I could not give reliable feedback on your wording this time. Think about whether you gave dates, and whether you answered the question first.'));
    }

    if (this.#retried) return [...lines, ...this.#finish()];
    this.stage = 'retry';
    lines.push(guide('Would you like to try your response to the employer again?'));
    return lines;
  }

  /** Forgets everything, for example when the caller hangs up. */
  clear() {
    this.stage = 'done';
    this.#statements = [];
    this.#draft = null;
    this.#last = [];
  }

  /** Runs a model call. A failure never ends the call; it uses the fallback. */
  async #ask(what, call) {
    try {
      return await call();
    } catch (error) {
      this.#onFallback(what, error);
      return null;
    }
  }

  #record(topic, text) {
    this.#statements.push({ id: `S${this.#statements.length + 1}`, topic, text });
  }

  #employer(line) {
    const { text, source, id } = assertEmployerLine(line);
    return { speaker: 'employer', text, source, id };
  }

  #finish(text = 'Good work today. This was practice, not legal advice. This app has cleared your answers. Goodbye.') {
    this.stage = 'done';
    this.#statements = [];
    this.#draft = null;
    return [guide(text)];
  }

  #say(lines) {
    this.#last = this.done ? [] : lines;
    return lines;
  }
}

export const isStop = (text) => STOP.test(text.trim().replace(FILLER, ''));
const saysYes = (text) => YES.test(text) && !NEGATED.test(text);
const saysNo = (text) => NO.test(text);
const guide = (text) => ({ speaker: 'guide', text });
const referee = (text) => ({ speaker: 'referee', text });
