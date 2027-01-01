// The acted voices. Every line the hearing itself can say is recorded ahead of time (npm run voices), so it plays at once.
// The words of a self-written case are not recorded: the browser's own voice reads them, and they are never sent anywhere to be voiced.
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { latenessCase } from './cases/index.js';
import { buildOwnCase } from './cases/own.js';
import { Hearing } from './hearing.js';
import { FOLLOW_UPS, NOTES } from './remarks.js';

export const FOLDER = path.resolve(import.meta.dirname, '../web/public/voices');

const WITNESS = 'on a phone hearing; a little defensive and matter-of-fact, thinking while speaking, natural conversational rhythm';
export const ACTORS = {
  guide: { voice: 'Aoede', style: 'a warm, relaxed person helping someone over the phone; friendly, natural, not salesy' },
  referee: { voice: 'Charon', style: 'a calm, experienced hearing officer on a phone call; unhurried, neutral, slightly tired, plain everyday delivery, not an announcer' },
  woman: { voice: 'Kore', style: `a store manager ${WITNESS}` },
  man: { voice: 'Puck', style: `a store manager ${WITNESS}` },
};

/** Who speaks a line: the guide, the referee, or a woman or man as the employer's witness. */
const actorFor = (line, caseFile) => (line.speaker === 'employer' ? caseFile.employer.voice : line.speaker);

/** The file name of a recording. It changes with the words or the actor, so an old recording can never play for a new line. */
export const recordingName = (actor, text) => `${createHash('sha256').update(JSON.stringify([ACTORS[actor], text])).digest('hex').slice(0, 20)}.mp3`;

const PROBE = '~~'; // marks words that belong to one person's case
const ownProbe = (ended, voice) =>
  buildOwnCase({ real: true, ended, voice, role: PROBE, facts: [{ date: '', text: PROBE }], claims: [PROBE, PROBE], answers: {} });
export const OWN_KINDS = ['fired', 'quit'].flatMap((ended) => ['woman', 'man'].map((voice) => ownProbe(ended, voice)));

/** In a self-written case the browser reads all the witness's lines, so one person never changes voice. */
const byBrowser = (line, caseFile) => Boolean(caseFile.own) && line.speaker === 'employer';

/** Every line of a case that is the same in each hearing, as { actor, text }, in the order they come up. */
export async function fixedLines(caseFile) {
  const model = { followUp: async () => 'F_ORDER', pickAnswer: async () => 'A_UNKNOWN', feedback: async () => [] };
  const found = new Map();
  const collect = (lines) => {
    for (const line of lines) if (!line.text.includes(PROBE) && !byBrowser(line, caseFile)) found.set(`${line.speaker} ${line.text}`, { actor: actorFor(line, caseFile), text: line.text });
  };
  const testimony = ['one', 'two', 'three', 'four'];
  const scripts = [
    ['yes', 'ready', 'I do', ...testimony, '', 'five', 'thing', 'thing', 'thing', 'no', 'no'],
    ['yes', 'ready', 'I do', ...testimony, 'No!', 'five', 'no', 'yes', 'no', 'yes', 'six'],
    ['', 'hmm', 'yes', 'hmm', 'ready', 'hmm', 'yes', ...testimony, '', 'five', 'yes', 'stop'],
    ['no'],
  ];
  for (const script of scripts) {
    const hearing = new Hearing({ caseFile: caseFile.real ? { ...caseFile, real: false } : caseFile, model, onMeanwhile: collect });
    collect(hearing.start());
    for (const words of script) collect(await hearing.hear(words));
  }
  collect(FOLLOW_UPS.map(({ text }) => ({ speaker: 'referee', text })));
  collect(caseFile.employer.answers.map(({ text }) => ({ speaker: 'employer', text })));
  collect(NOTES.map(({ text }) => ({ speaker: 'guide', text })));
  return [...found.values()];
}

/** Finds recordings. Without the folder, every line is simply unrecorded. */
export class Recordings {
  #files;
  #lists = new Map();

  constructor(folder = FOLDER) {
    try {
      this.#files = new Set(readdirSync(folder));
    } catch {
      this.#files = new Set();
    }
  }

  /** The address of a line's recording, or null if the browser's own voice should read it. */
  url(line, caseFile) {
    return byBrowser(line, caseFile) ? null : this.#file(actorFor(line, caseFile), line.text);
  }

  #file(actor, text) {
    const name = recordingName(actor, text);
    return this.#files.has(name) ? `/voices/${name}` : null;
  }

  /** The first thing anyone hears, so the page can fetch it before the practice starts. */
  async welcome() {
    const [made, own] = await Promise.all([latenessCase, OWN_KINDS[0]].map((caseFile) => this.forCase(caseFile)));
    return { made: made[0] ?? null, own: own[0] ?? null };
  }

  /** The recordings a hearing may need, so the page can fetch them early. */
  forCase(caseFile) {
    const { own, id, employer, referee } = caseFile;
    const key = own ? `${employer.voice} ${referee.issue}` : id;
    if (!this.#lists.has(key)) {
      const model = own ? OWN_KINDS.find((kind) => kind.employer.voice === employer.voice && kind.referee.issue === referee.issue) : caseFile;
      this.#lists.set(key, fixedLines(model).then((lines) => lines.map(({ actor, text }) => this.#file(actor, text)).filter(Boolean)));
    }
    return this.#lists.get(key);
  }
}
