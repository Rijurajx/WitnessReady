import { Hearing, isStop } from './hearing.js';

// Google voices listed in Twilio's text-to-speech docs. Each speaker needs to sound like a different person.
export const VOICES = {
  guide: 'en-US-Chirp3-HD-Aoede',
  referee: 'en-US-Chirp3-HD-Charon',
  woman: 'en-US-Chirp3-HD-Kore', // the employer's witness, depending on the case
  man: 'en-US-Chirp3-HD-Puck',
};

export const TIMING = {
  silence: 12_000, // quiet time before asking if the caller is still there
  testimonyPause: 1_500, // quiet time before the employer continues
  maxCall: 10 * 60_000,
  fastestSpeech: 45, // ms per character; speech cannot have finished sooner than this
  slowestSpeech: 95, // ms per character; used if Twilio never says the speech finished
};
const MAX_SILENCES = 3;

/** Connects one Conversation Relay session to one practice hearing. */
export class PhoneCall {
  #send;
  #log;
  #timing;
  #hearing;
  #voice = 'guide'; // the call's starting voice, set in the TwiML
  #timer = null;
  #maxTimer = null;
  #busy = false;
  #stopRequested = false;
  #silences = 0;
  #earliestEnd = 0; // when the current speech could finish, at the fastest and slowest
  #latestEnd = 0;
  #closed = false;
  #model;
  #keys = ''; // digits pressed so far

  /** `log` receives event names only, never the caller's words. */
  constructor({ send, model, findCase, log = () => {}, timing = {} }) {
    this.#send = send;
    this.#model = model;
    this.#log = log;
    this.#timing = { ...TIMING, ...timing };
    this.#hearing = new Hearing({
      findCase,
      model,
      onMeanwhile: (lines) => this.#speak(lines),
      onFallback: (what, error) => log('fallback', what, error.status ?? error.name),
    });
  }

  get closed() {
    return this.#closed;
  }

  /** Handles one message from Twilio. */
  async receive(message) {
    if (this.#closed) return;
    switch (message.type) {
      case 'setup':
        this.#maxTimer = setTimeout(() => this.#timeUp(), this.#timing.maxCall);
        this.#speak(this.#hearing.start());
        this.#model.warmUp();
        break;
      case 'prompt':
        if (message.last !== false && message.voicePrompt?.trim()) {
          this.#silences = 0;
          this.#keys = '';
          await this.#hear(message.voicePrompt);
        }
        break;
      case 'dtmf':
        await this.#press(message.digit);
        break;
      case 'interrupt':
        this.#earliestEnd = this.#latestEnd = 0;
        this.#wait();
        break;
      case 'info':
        this.#speakerEvent(message);
        break;
      case 'error':
        this.#log('twilio error', message.description);
        break;
    }
  }

  /** The caller hung up or the connection dropped. */
  close() {
    this.#closed = true;
    clearTimeout(this.#timer);
    clearTimeout(this.#maxTimer);
    this.#hearing.clear();
  }

  /** Keys only matter when a case code is wanted. The star key starts over. */
  async #press(digit) {
    if (!['choose', 'code'].includes(this.#hearing.stage)) return;
    this.#silences = 0;
    this.#keys = digit === '*' ? '' : this.#keys + String(digit).replace(/\D/g, '');
    if (this.#keys.length < 6) return this.#wait();
    const code = this.#keys;
    this.#keys = '';
    await this.#hear(code);
  }

  async #hear(text) {
    if (this.#hearing.done) return;
    if (this.#busy) {
      // Words that arrive while a reply is being prepared would answer the wrong question. Only honor "stop".
      this.#stopRequested ||= isStop(text);
      return;
    }
    clearTimeout(this.#timer);
    this.#busy = true;
    let lines = await this.#hearing.hear(text);
    if (this.#stopRequested && !this.#hearing.done) lines = await this.#hearing.hear('stop');
    this.#busy = false;
    if (this.#closed) return this.#hearing.clear();
    this.#speak(lines);
  }

  #speak(lines) {
    // The employer's first statement can be interrupted, because waiting is part of the practice.
    // The guide can be interrupted for convenience. The referee cannot.
    const testifying = this.#hearing.stage === 'employer_testimony';
    let characters = 0;
    for (const { speaker, text, quote } of lines) {
      if (speaker !== this.#voice) {
        this.#send({ type: 'config', language: { code: 'en-US', voice: VOICES[speaker] ?? VOICES[this.#hearing.caseFile.employer.voice] } });
        this.#voice = speaker;
      }
      const token = (quote ? `You said: "${quote}${/[.!?]$/.test(quote) ? '' : '.'}" ${text}` : text).replace(/[<>*_#]/g, '');
      const interruptible = !this.#hearing.done && (speaker === 'guide' || (speaker === 'employer' && testifying));
      this.#send({ type: 'text', token, last: true, interruptible });
      characters += token.length;
    }
    this.#earliestEnd = Date.now() + characters * this.#timing.fastestSpeech;
    this.#latestEnd = Date.now() + characters * this.#timing.slowestSpeech;
    this.#wait(until(this.#latestEnd));
  }

  #speakerEvent({ name, value }) {
    const on = value === true || value === 'on';
    if (name === 'agentSpeaking') {
      // "Off" can also mean a short gap between two lines, so never finish before the earliest end.
      this.#wait(until(on ? this.#latestEnd : this.#earliestEnd));
    } else if (name === 'clientSpeaking') {
      if (on) this.#wait(60_000); // normally replaced when the caller stops
      else this.#wait();
    }
  }

  /** Decides what happens if the line stays quiet, starting `delay` ms from now. */
  #wait(delay = 0) {
    clearTimeout(this.#timer);
    if (this.#closed || this.#busy) return;
    const { stage, done } = this.#hearing;
    if (done) {
      this.#timer = setTimeout(() => this.#hangUp(), delay);
    } else if (stage === 'employer_testimony') {
      this.#timer = setTimeout(() => this.#hear(''), delay + this.#timing.testimonyPause);
    } else {
      this.#timer = setTimeout(() => this.#silent(), delay + this.#timing.silence);
    }
  }

  async #silent() {
    this.#silences += 1;
    if (this.#silences < MAX_SILENCES) return this.#hear('');
    this.#log('ended: caller silent');
    await this.#hear('stop');
  }

  async #timeUp() {
    this.#log('ended: time limit');
    this.#stopRequested = true;
    await this.#hear('stop');
  }

  #hangUp() {
    this.#send({ type: 'end' });
    this.close();
  }
}

const until = (time) => Math.max(0, time - Date.now());
