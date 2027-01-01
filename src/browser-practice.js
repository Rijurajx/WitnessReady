import { Hearing, isStop } from './hearing.js';

const MAX_TEXT = 2_000;
const HEARING_BEGINS = 'account'; // practices that end before this are not worth keeping

export const LIMITS = {
  maxPractice: 20 * 60_000,
  idle: 5 * 60_000,
};

/**
 * One practice hearing in a web page. The page handles the voices and the
 * microphone; this side runs the same Hearing the phone line uses.
 *
 * Page sends:  { type: 'soon', text } (the caller may have finished a question, so an answer can be prepared)
 *              { type: 'say', text } or { type: 'quiet' } (the caller let the witness continue)
 * Page gets:   { type: 'lines', stage, lines } and finally { type: 'ended', summary }
 */
export class BrowserPractice {
  /** Resolves once the practice is saved. */
  saved = Promise.resolve();
  #send;
  #save;
  #log;
  #hearing;
  #model;
  #limits;
  #voice;
  #busy = false;
  #stopRequested = false;
  #ended = false;
  #startedAt = Date.now();
  #stageSince = Date.now();
  #stages = []; // [{ stage, ms }]
  #interruptions = 0;
  #reached = new Set();
  #maxTimer;
  #idleTimer;

  /** `voice(line)` returns the address of a line's audio, or null to use the browser's own voice.
   * `save(summary)` stores the practice and resolves to its id, or null for guests. It never receives the caller's words. */
  constructor({ caseFile, send, model, voice = () => null, save = async () => null, log = () => {}, limits = {} }) {
    this.#send = send;
    this.#save = save;
    this.#log = log;
    this.#model = model;
    this.#voice = voice;
    this.#limits = { ...LIMITS, ...limits };
    this.#hearing = new Hearing({
      caseFile,
      model,
      onMeanwhile: (lines) => this.#ended || this.#speak(lines, { more: true }),
      onFallback: (what, error) => log('fallback', what, error.status ?? error.name),
    });
  }

  start() {
    this.#maxTimer = setTimeout(() => this.#stop(), this.#limits.maxPractice);
    this.#stayAwake();
    this.#model.warmUp();
    this.#speak(this.#hearing.start());
  }

  /** `more` means the next lines are on their way and should follow these. */
  #speak(lines, extra) {
    this.#send({ type: 'lines', stage: this.#hearing.stage, lines: lines.map((line) => ({ ...line, audio: this.#voice(line) })), ...extra });
  }

  async receive(message) {
    if (this.#ended) return;
    this.#stayAwake();
    if (message?.type === 'say' && typeof message.text === 'string') {
      const text = message.text.trim().slice(0, MAX_TEXT);
      if (text) await this.#hear(text);
    } else if (message?.type === 'soon' && typeof message.text === 'string' && !this.#busy) {
      this.#hearing.prepare(message.text.trim().slice(0, MAX_TEXT));
    } else if (message?.type === 'quiet' && this.#hearing.stage === 'employer_testimony') {
      await this.#hear('');
    }
  }

  /** The page closed, or the practice finished. */
  close() {
    this.#end();
  }

  async #hear(text) {
    if (this.#busy) {
      this.#stopRequested ||= isStop(text);
      return;
    }
    this.#busy = true;
    const before = this.#hearing.stage;
    if (before === 'employer_testimony' && text && !isStop(text)) this.#interruptions += 1;
    let lines = await this.#hearing.hear(text);
    if (this.#stopRequested && !this.#hearing.done) lines = await this.#hearing.hear('stop');
    this.#busy = false;
    if (this.#ended) return this.#hearing.clear();
    this.#track(before);
    this.#speak(lines);
    if (this.#hearing.done) this.#end();
  }

  #track(before) {
    const { stage } = this.#hearing;
    this.#reached.add(stage);
    if (stage === before) return;
    const now = Date.now();
    this.#stages.push({ stage: before, ms: now - this.#stageSince });
    this.#stageSince = now;
  }

  async #stop() {
    this.#stopRequested = true;
    await this.#hear('stop');
  }

  #stayAwake() {
    clearTimeout(this.#idleTimer);
    this.#idleTimer = setTimeout(() => this.#stop(), this.#limits.idle);
  }

  #end() {
    if (this.#ended) return;
    this.#ended = true;
    clearTimeout(this.#maxTimer);
    clearTimeout(this.#idleTimer);
    const { stage } = this.#hearing;
    if (stage !== 'done') this.#stages.push({ stage, ms: Date.now() - this.#stageSince });
    this.#hearing.clear();
    const summary = {
      caseId: this.#hearing.caseFile.id,
      startedAt: this.#startedAt,
      durationMs: Date.now() - this.#startedAt,
      completed: this.#reached.has('retry'),
      interruptions: this.#interruptions,
      retried: this.#reached.has('retry_answer'),
      stages: this.#stages,
    };
    this.saved = this.#finish(summary);
  }

  /** A database problem loses the history entry, never the ending the caller sees. */
  async #finish(summary) {
    let id = null;
    try {
      if (this.#reached.has(HEARING_BEGINS)) id = await this.#save(summary);
    } catch (error) {
      this.#log('practice not saved', error.name);
    }
    this.#send({ type: 'ended', summary: { ...summary, id } });
  }
}
