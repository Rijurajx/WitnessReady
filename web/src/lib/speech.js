// Voices and speech recognition. Both are optional: the practice works by reading and typing.
// A line plays its acted voice if it has one. The browser's own voice is the backup.

import { play } from './audio.js';

const synth = window.speechSynthesis;
const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;

export const canSpeak = Boolean(synth);
export const canListen = Boolean(Recognition);
synth?.getVoices(); // the list loads in the background, so ask for it early

const READING_MS = 42; // per character, when the sound is off
const SLOWEST_MS = 120; // per character; some browsers never report the end of speech

// Voice names differ by system, so each person gets a wish list and a pitch that keeps them apart.
const CAST = {
  guide: { wishes: [/samantha/i, /google us english/i, /aria/i, /jenny/i], pitch: 1.05, rate: 1.02 },
  referee: { wishes: [/google uk english male/i, /daniel/i, /guy/i, /davis/i, /alex/i], pitch: 0.8, rate: 0.96 },
  // The employer's witness, depending on the case. Few devices have a second man's voice, so the last wishes are the referee's.
  woman: { wishes: [/google uk english female/i, /karen/i, /moira/i, /michelle/i, /zira/i], pitch: 1.15, rate: 1 },
  man: { wishes: [/rishi/i, /aaron/i, /\bmark\b/i, /fred/i, /google uk english male/i, /daniel/i, /david/i], pitch: 1.2, rate: 1.06 },
};

function voiceFor(part) {
  const english = synth.getVoices().filter((voice) => voice.lang.startsWith('en'));
  for (const wish of CAST[part].wishes) {
    const voice = english.find((v) => wish.test(v.name));
    if (voice) return voice;
  }
  return english[Object.keys(CAST).indexOf(part) % (english.length || 1)] ?? null;
}

/** Says one line. `witness` is 'woman' or 'man'. Returns { done, cancel }; `done` resolves when the line ends or is cancelled. */
export function say(line, options) {
  if (!options.sound || !line.audio) return sayPlainly(line, options);
  let speech = play(line.audio);
  let cancelled = false;
  const done = speech.done.then((played) => {
    if (played || cancelled) return undefined;
    speech = sayPlainly(line, options);
    return speech.done;
  });
  return {
    done,
    cancel: () => {
      cancelled = true;
      speech.cancel();
    },
  };
}

/** Uses the browser's own voice, or waits as long as reading takes. */
function sayPlainly({ speaker, text, quote = '' }, { sound, witness }) {
  const part = speaker === 'employer' ? witness : speaker;
  let finish;
  let timer;
  const done = new Promise((resolve) => (finish = resolve));
  const readSilently = () => {
    clearTimeout(timer);
    timer = setTimeout(finish, 700 + (text.length + quote.length) * READING_MS);
  };
  if (sound && canSpeak) {
    const { pitch, rate } = CAST[part];
    const utterance = new SpeechSynthesisUtterance(text);
    let started = false;
    Object.assign(utterance, {
      voice: voiceFor(part),
      lang: 'en-US',
      pitch,
      rate,
      onstart: () => (started = true),
      onend: () => (started ? finish() : readSilently()), // a browser with no voices ends at once
      onerror: readSilently,
    });
    timer = setTimeout(finish, 3_000 + text.length * SLOWEST_MS);
    synth.speak(utterance);
  } else {
    readSilently();
  }
  done.then(() => clearTimeout(timer));
  return {
    done,
    cancel: () => {
      if (sound && canSpeak) synth.cancel();
      finish();
    },
  };
}

const PAUSE_MS = 2_000; // people stop to think while giving testimony
const QUESTION_PAUSE_MS = 1_200; // a question is shorter, and has a clear end
const LULL_MS = 450; // long enough to start preparing a reply, in case they have finished
const SHORT_PAUSE_MS = 700; // after a complete short answer
const SHORT = /^(yes|yeah|yep|no|nope|ready|okay|i do|i'm ready|yes i do|yes i'm ready|yes please|no thank you|no thanks|repeat|stop)$/i;

/** Listens until the caller pauses, then calls onDone(text). `onLull(text)` comes earlier, and they may still go on. Returns a stop function that discards what was heard. */
export function listen({ question, onText, onLull, onDone, onError }) {
  const recognition = new Recognition();
  Object.assign(recognition, { lang: 'en-US', continuous: true, interimResults: true });
  let text = '';
  let timer;
  let lull;
  let live = true;
  const end = (report) => {
    if (!live) return;
    live = false;
    clearTimeout(timer);
    clearTimeout(lull);
    recognition.abort();
    report?.();
  };
  recognition.onresult = (event) => {
    text = Array.from(event.results, (result) => result[0].transcript.trim()).join(' ');
    onText(text);
    clearTimeout(timer);
    clearTimeout(lull);
    lull = setTimeout(() => onLull(text), LULL_MS);
    timer = setTimeout(() => end(() => onDone(text)), SHORT.test(text.replace(/’/g, "'").replace(/[.,!?]/g, '')) ? SHORT_PAUSE_MS : question ? QUESTION_PAUSE_MS : PAUSE_MS);
  };
  recognition.onerror = ({ error }) => {
    if (error !== 'no-speech' && error !== 'aborted') end(() => onError(error));
  };
  recognition.onend = () => {
    if (!live) return;
    if (text) return end(() => onDone(text));
    try {
      recognition.start(); // the browser gave up waiting; keep listening
    } catch {
      end(() => onError('unavailable'));
    }
  };
  recognition.start();
  return () => end();
}
