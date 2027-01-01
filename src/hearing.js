import { assertEmployerLine } from './guards.js';
import { CASES } from './cases/index.js';
import { instantAnswer, isQuestion } from './instant.js';
import { OfflineModel } from './model.js';
import { clearGuess, followUpsFor, remarkFor } from './remarks.js';

const backup = new OfflineModel(); // keyword rules, used when the model is slow or fails

const YES = /^(yes|yeah|yep|yup|sure|ok|okay|ready|i do|i swear|i affirm|i agree|go ahead|let'?s (go|start|begin))\b/i;
const NO = /^(no|nope|nah|not (now|really|yet)|i don'?t|i do not|none|nothing)\b/i;
const NO_MORE = /^(that'?s (all|it|everything)|that is (all|it|everything)|i'?m (done|good|finished|all set))\b/i;
const NEGATED = /\b(not|don'?t|won'?t|can'?t)\b/i;
const STOP = /^(please )?(stop|quit|exit|goodbye|bye|end (the )?(practice|call|hearing))( please)?[.!, ]*$/i;
const FILLER = /^((um+|uh+|er+|well|oh|hello|hi)[,.]? +)+/i; // speech transcripts often start with these
const clean = (raw) => raw.trim().replace(/[’‘]/g, "'").replace(FILLER, ''); // phones type curly apostrophes
const REPEAT = /\b(repeat (that|the question|it)|say (that|it) again|what was the question|come again)\b|^(please )?(repeat|pardon|sorry|what)( please)?[.!? ]*$/i;

const MAX_QUESTIONS = 3; // for the employer's witness
const MAX_EARLY = 3; // early answers per question, because the free AI tier is small

const CHOICES = CASES.map(({ choice }) => `Say ${choice.say}, ${choice.about}.`).join(' ');
const OWN_CHOICE = ' Or, if you wrote your own case on the website, say my case.';
const OWN = /\b(my|own) (own )?(case|one|story)\b|\bmy own\b/i;
const CODE_LENGTH = 6;
const MAX_CODE_TRIES = 3;

/**
 * Runs one practice hearing. Code owns the stages; the model only picks
 * from written lines: a follow-up question, an employer answer, and feedback.
 *
 * start() and hear(text) return the lines to speak: { speaker, text, source?, quote? }.
 * `quote` is something the caller said, to show or read before the line.
 * An empty string passed to hear() means the caller stayed silent.
 * Without a `caseFile`, the guide asks the caller to choose one. `findCase(code)` looks up a case someone wrote on the website.
 * `onMeanwhile(lines)` gets a short line to speak while the model thinks, so the caller never waits in silence.
 * A case marked as real never uses the AI model, only the built-in rules.
 */
export class Hearing {
  #case = null;
  #model;
  #onFallback;
  #findCase;
  #onMeanwhile;
  #codeTries = 0;
  #statements = []; // the caller's testimony, word for word
  #interruptions = 0;
  #questions = 0;
  #retried = false;
  #last = [];
  #early = null; // an answer being found before the question is surely over: { text, answer }
  #earlyTries = 0; // for this question
  #draft = null; // feedback being prepared while the caller asks questions and closes

  stage = 'consent';

  constructor({ caseFile = null, findCase = null, model, onFallback = () => {}, onMeanwhile = () => {} }) {
    this.#model = model;
    if (caseFile) this.#use(caseFile);
    this.#findCase = findCase;
    this.#onFallback = onFallback;
    this.#onMeanwhile = onMeanwhile;
  }

  /** The chosen case, or null if the caller has not chosen yet. */
  get caseFile() {
    return this.#case;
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
          `${this.#case?.own ? 'This is the case you wrote. Please leave out real names and ID numbers.' : this.#case ? 'The case is made up, so please do not share personal details.' : 'Please do not share real names, ID numbers or other personal details.'} ` +
          'You can say repeat or stop at any time. Would you like to begin?',
      ),
    ]);
  }

  /** Starts finding the witness's answer while the caller may still be speaking. The words are used only if they turn out to be the question. */
  prepare(raw) {
    const text = clean(raw);
    if (this.stage !== 'question' || !text || text === this.#early?.text || this.#earlyTries >= MAX_EARLY) return;
    if (isStop(text) || hasNoMore(text) || isJustYes(text) || (REPEAT.test(text) && text.length < 60)) return;
    this.#earlyTries += 1;
    this.#early = { text, answer: this.#employerAnswer(text) };
  }

  async hear(raw) {
    const text = clean(raw);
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
      if (this.#case) return this.#brief();
      this.stage = 'choose';
      return [guide(`You can practice one of ${CASES.length} made-up cases. ${this.#choices}`)];
    },

    choose: (text) => {
      if (this.#findCase) {
        if (digitsIn(text).length === CODE_LENGTH) return this.#open(digitsIn(text));
        if (OWN.test(text)) {
          this.stage = 'code';
          return [guide('Please enter the six-digit code from the website on your keypad, or say it one digit at a time.')];
        }
      }
      const chosen = CASES.filter(({ choice }) => choice.match.test(text));
      if (chosen.length !== 1) return [guide(`I did not catch which case. ${this.#choices}`)];
      this.#use(chosen[0]);
      return this.#brief();
    },

    code: (text) => {
      if (saysNo(text)) return this.#chooseAgain('Okay.');
      const code = digitsIn(text);
      if (code.length !== CODE_LENGTH) return [guide('I need all six digits. Please enter them on your keypad, or say them one at a time.')];
      return this.#open(code);
    },

    briefing: (text) => {
      if (!saysYes(text)) return [guide('Say ready to start, or repeat to hear the facts again.')];
      this.stage = 'oath';
      const { name, role } = this.#case.employer;
      return [
        referee(
          `This is a practice hearing. I am the simulated referee. Also on the line is ${name}, ${this.#case.own ? 'speaking for the employer' : role}. ` +
            `${this.#case.referee.issue} ` +
            'I will question you first, and then the employer. You can each question the other. Please do not interrupt. ' +
            'For practice, do you swear or affirm that your testimony will be the truth?',
        ),
      ];
    },

    oath: (text) => {
      if (!saysYes(text)) return [referee('I need a yes or no. Do you swear or affirm to tell the truth?')];
      this.stage = 'account';
      return [referee(`Thank you. ${this.#case.referee.account}`)];
    },

    account: async (text) => {
      this.#record('account', text);
      this.stage = 'follow_up';
      this.#onMeanwhile([referee('Okay. Let me ask you a little more about that.')]);
      return [referee(await this.#followUp())];
    },

    follow_up: (text) => {
      this.#record('follow_up', text);
      this.stage = 'key_question';
      return [referee(this.#case.referee.keyQuestion)];
    },

    key_question: (text) => {
      this.#record('key_question', text);
      this.stage = 'cross_question';
      const { name, crossQuestion } = this.#case.employer;
      return [referee(`Thank you. ${name}, do you have a question for ${this.#case.player.first}?`), this.#employer(crossQuestion)];
    },

    cross_question: (text) => {
      this.#record('cross_question', text);
      this.stage = 'employer_testimony';
      return [
        referee(`Thank you. ${this.#case.employer.name}, now it is your turn to testify. Please tell me why the employment ended.`),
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
      return [referee(`Do you have any questions for ${this.#case.employer.name}? You may ask up to three, one at a time.`)];
    },

    question: async (text) => {
      if (hasNoMore(text)) return this.#lastWord();
      if (isJustYes(text)) return [referee('Go ahead and ask your question.')];
      const early = this.#early?.text === text ? this.#early.answer : null;
      this.#early = null;
      this.#earlyTries = 0;
      const answer = this.#employer(await (early ?? this.#employerAnswer(text)));
      this.#questions += 1;
      if (this.#questions === MAX_QUESTIONS) return [answer, ...this.#lastWord()];
      return [answer, referee('Do you have another question?')];
    },

    closing: async (text) => {
      if (isJustYes(text)) return [referee('Go ahead.')];
      return [referee('Thank you both. That ends the practice hearing.'), ...(await this.#feedback())];
    },

    retry: (text) => {
      if (!saysYes(text)) return this.#finish();
      this.#retried = true;
      this.stage = 'retry_answer';
      return [referee(this.#case.referee.retry)];
    },

    retry_answer: async (text) => {
      this.#statements = [];
      this.#interruptions = 0;
      this.#record('response', text);
      this.#draft = this.#draftFeedback();
      return this.#feedback();
    },
  };

  get #choices() {
    return CHOICES + (this.#findCase ? OWN_CHOICE : '');
  }

  #use(caseFile) {
    this.#case = caseFile;
    if (caseFile.real) this.#model = backup;
  }

  #chooseAgain(reason) {
    this.stage = 'choose';
    return [guide(`${reason} ${this.#choices}`)];
  }

  async #open(code) {
    let found;
    try {
      found = await this.#findCase(code);
    } catch (error) {
      this.#onFallback('saved case', error);
      return this.#chooseAgain('I cannot reach saved cases right now, but the made-up ones work.');
    }
    if (found) {
      this.#use(found);
      return this.#brief();
    }
    this.#codeTries += 1;
    if (this.#codeTries >= MAX_CODE_TRIES) {
      this.#findCase = null; // no more guessing on this call
      return this.#chooseAgain('I could not find that code either, so let us use a made-up case.');
    }
    this.stage = 'code';
    return [guide('I could not find a case with that code. It may have expired. Please try again, or say no to choose a made-up case.')];
  }

  #brief() {
    this.stage = 'briefing';
    return [
      guide(this.#case.briefing),
      guide('A real hearing is longer, and may run in a different order. Say ready when you want to start, or repeat to hear that again.'),
    ];
  }

  #lastWord() {
    this.stage = 'closing';
    return [referee('Before I close the hearing, is there anything you would like to add?')];
  }

  async #followUp() {
    const statements = this.#statements.map((s) => s.text);
    const options = followUpsFor(statements.at(-1));
    const ask = { facts: this.#case.refereeFacts, statements, options };
    const id = await this.#ask('follow-up', () => this.#model.followUp(ask));
    const picked = options.find((option) => option.id === id);
    if (id && !picked) this.#onFallback('follow-up', new Error('not on the list'));
    return (picked ?? options.find(({ cue }) => cue)).text;
  }

  async #employerAnswer(question) {
    const { answers } = this.#case.employer;
    const id =
      instantAnswer(question, answers) ??
      (await this.#ask('employer answer', () => this.#model.pickAnswer({ question, answers }))) ??
      (await backup.pickAnswer({ question, answers }));
    return answers.find((a) => a.id === id) ?? answers.find((a) => a.id === 'A_UNKNOWN');
  }

  async #draftFeedback() {
    const statements = this.statements;
    const texts = statements.map((s) => s.text);
    const picked = (await this.#ask('feedback', () => this.#model.feedback({ statements }))) ?? (await backup.feedback({ statements }));
    const fitting = picked.map((item) => remarkFor(item, texts)).filter(Boolean);
    if (fitting.length < picked.length) this.#onFallback('feedback', new Error('did not fit the words'));
    // A clear guess always comes first, whether or not the AI noticed it.
    const guess = texts.map(clearGuess).find(Boolean);
    if (guess) fitting.unshift(remarkFor({ quote: guess, note_id: 'N_GUESS' }, texts));
    const safe = fitting.filter((item, i) => fitting.findIndex(({ note }) => note === item.note) === i);
    return safe;
  }

  async #feedback() {
    const safe = await this.#draft;

    const lines = [guide('I am the practice guide again. Here is how you came across.')];
    if (this.#interruptions) {
      lines.push(guide('You spoke while the employer was testifying. Try noting your point and waiting for your turn.'));
    }
    const room = this.#interruptions ? 1 : 2;
    for (const { quote, note } of safe.slice(0, room)) lines.push({ ...guide(note), quote });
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
    this.#early = null;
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
const DIGITS = { zero: 0, oh: 0, o: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
/** The digits in "12 34 56" or "one two three, four five six". */
const digitsIn = (text) => (text.toLowerCase().match(/\d|[a-z]+/g) ?? []).map((w) => (/\d/.test(w) ? w : DIGITS[w] ?? '')).join('');
const saysNo = (text) => NO.test(text);
const isJustYes = (text) => saysYes(text) && text.split(/\s+/).length <= 4;
/** "No, thanks" ends the questions. "No, but did you write it down?" is another question. */
const hasNoMore = (text) => NO_MORE.test(text) || (saysNo(text) && !isQuestion(text.replace(/^(no|nope|nah)\b[,.! ]*/i, '')));
const guide = (text) => ({ speaker: 'guide', text });
const referee = (text) => ({ speaker: 'referee', text });
