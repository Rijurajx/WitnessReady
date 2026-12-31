// Plays Twilio's side of a phone call, using the message formats in Twilio's Conversation Relay docs.
// Speech is instant: the caller hears each line, then Twilio reports that the agent stopped speaking.
import { once } from 'node:events';
import twilio from 'twilio';
import WebSocket from 'ws';
import { createPhoneLine } from '../../src/phone-line.js';
import { createServer } from '../../src/server.js';
import { VOICES } from '../../src/phone.js';

export const AUTH_TOKEN = 'test-token';
export const PUBLIC_URL = 'https://practice.example.com';
const SPEAKERS = Object.fromEntries(Object.entries(VOICES).map(([speaker, voice]) => [voice, speaker === 'woman' || speaker === 'man' ? 'employer' : speaker]));

export const sign = (url, params = {}) => twilio.getExpectedTwilioSignature(AUTH_TOKEN, url, params);

export async function startServer(options) {
  const server = createServer({ phoneLine: createPhoneLine({ authToken: AUTH_TOKEN, publicUrl: PUBLIC_URL, ...options }) });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, port: server.address().port, stop: () => server.shutDown() };
}

/** Rejects anything Twilio's docs would reject. */
function validate(message) {
  const allowed = {
    text: ['type', 'token', 'last', 'interruptible'],
    config: ['type', 'language'],
    end: ['type'],
  }[message.type];
  if (!allowed) throw new Error(`Unknown message type: ${message.type}`);
  for (const key of Object.keys(message)) if (!allowed.includes(key)) throw new Error(`Unknown field: ${key}`);
  if (message.type === 'text' && !message.token) throw new Error('Empty text');
  if (message.type === 'config' && !SPEAKERS[message.language.voice]) throw new Error('Unknown voice');
}

export class FakeCall {
  heard = []; // { speaker, text, interruptible }
  errors = [];
  ended = false; // our app sent "end"
  closed = false;
  #speaker = 'guide';
  #voice = VOICES.guide;
  #waiting = [];

  static async dial(port, { signature = sign('wss://practice.example.com/call'), onLine } = {}) {
    const call = new FakeCall();
    call.onLine = onLine;
    call.ws = new WebSocket(`ws://127.0.0.1:${port}/call`, { headers: signature ? { 'x-twilio-signature': signature } : {} });
    call.ws.on('message', (data) => call.#receive(JSON.parse(data)));
    call.ws.on('close', () => {
      call.closed = true;
      call.#check();
    });
    await once(call.ws, 'open');
    call.send({ type: 'setup', sessionId: 'VX0', callSid: 'CA0', from: '+18005550100', to: '+18005550101', direction: 'inbound' });
    return call;
  }

  send(message) {
    this.ws.send(JSON.stringify(message));
  }
  say(text) {
    this.send({ type: 'prompt', voicePrompt: text, lang: 'en-US', last: true });
  }
  finishSpeech() {
    this.send({ type: 'info', name: 'agentSpeaking', value: 'off' });
  }
  hangUp() {
    this.ws.close();
  }

  /** Waits until the caller hears a line matching `pattern`, and returns that line. */
  hears(pattern, ms = 3_000) {
    return this.until(() => {
      const index = this.heard.findIndex((l) => !l.seen && pattern.test(l.text));
      if (index < 0) return null;
      for (const line of this.heard.slice(0, index + 1)) line.seen = true;
      return this.heard[index];
    }, `to hear ${pattern}`, ms);
  }

  until(check, what, ms = 3_000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting ${what}`)), ms);
      this.#waiting.push(() => {
        const found = check();
        if (found) {
          clearTimeout(timer);
          resolve(found);
        }
        return found;
      });
      this.#check();
    });
  }

  #check() {
    this.#waiting = this.#waiting.filter((attempt) => !attempt());
  }

  #receive(message) {
    try {
      validate(message);
    } catch (error) {
      this.errors.push(error.message);
    }
    if (message.type === 'config') {
      this.#voice = message.language?.voice;
      this.#speaker = SPEAKERS[this.#voice];
    }
    if (message.type === 'text') {
      const line = { speaker: this.#speaker, text: message.token, interruptible: message.interruptible };
      this.heard.push(line);
      if (line.speaker === 'employer') this.employerVoice = this.#voice;
      this.onLine?.(line);
    }
    if (message.type === 'end') {
      this.ended = true;
      this.ws.close();
    }
    this.#check();
  }
}
