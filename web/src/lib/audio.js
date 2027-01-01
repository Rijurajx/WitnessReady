// Plays the acted voices. Recordings are fetched early, so they start at once.

let context = null;
const clips = new Map(); // by address
const files = new Map(); // fetched before the first click, when sound is not allowed yet

/** Browsers only allow sound after a click, so call this from one. */
export function unlock() {
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (!Context) return;
  context ??= new Context();
  if (context.state !== 'running') context.resume().catch(() => {});
}

async function fetchFile(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('no recording');
  return response.arrayBuffer();
}

/** Fetches the welcome, so the first voice starts soon after the click. `own` is for a case someone wrote. */
export async function fetchWelcome(own) {
  try {
    const url = (await (await fetch('/api/voices')).json())[own ? 'own' : 'made'];
    if (url && !files.has(url) && !clips.has(url)) files.set(url, fetchFile(url));
    await files.get(url);
  } catch {
    files.clear(); // it is fetched again when it is needed
  }
}

/** Fetches a recording once. Resolves to its sound, or to null if that failed. */
export function fetchClip(url) {
  if (!context) return Promise.resolve(null);
  if (!clips.has(url)) {
    const load = async () => {
      const file = files.get(url) ?? fetchFile(url);
      files.delete(url); // decoding uses it up
      return context.decodeAudioData(await file);
    };
    clips.set(url, load().catch(() => (clips.delete(url), null)));
  }
  return clips.get(url);
}

/** Fetches recordings a few at a time, in the order they will be needed. */
export function fetchEarly(urls) {
  const queue = [...urls];
  const next = async () => {
    for (let url = queue.shift(); url; url = queue.shift()) await fetchClip(url);
  };
  for (let i = 0; i < 3; i += 1) next();
}

const PATIENCE_MS = 2_500; // how long to wait for the first sound

/**
 * Plays a clip. `done` resolves to true when it has played or was cancelled,
 * or to false if no sound could be played, so the caller can use another voice.
 */
export function play(url) {
  let finish;
  let source;
  const done = new Promise((resolve) => (finish = resolve));
  const tooSlow = setTimeout(() => finish(false), PATIENCE_MS);
  let over = false;
  done.then(() => {
    over = true;
    clearTimeout(tooSlow);
    if (source) source.onended = null;
    source?.stop();
  });
  (async () => {
    const sound = await fetchClip(url);
    if (!sound) return finish(false);
    if (context.state !== 'running') await context.resume(); // waits until the browser allows sound
    if (over) return;
    clearTimeout(tooSlow);
    source = context.createBufferSource();
    source.buffer = sound;
    source.connect(context.destination);
    source.onended = () => finish(true);
    source.start();
  })().catch(() => finish(false));
  return { done, cancel: () => finish(true) };
}
