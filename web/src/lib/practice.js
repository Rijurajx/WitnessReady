import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchClip, fetchEarly, unlock } from './audio.js';
import { canListen, listen, say } from './speech.js';

const TESTIMONY_PAUSE = 1_500; // how long the witness waits before carrying on
const NOTHING = { phase: 'lobby', lines: [], current: null, stage: 'consent', summary: null, problem: '' };

/**
 * Runs one practice in the page.
 * phase: lobby, connecting, speaking, pause (the witness takes a breath), yours, waiting, ended, failed
 */
export function usePractice() {
  const [state, setState] = useState(NOTHING);
  const [sound, setSoundState] = useState(true);
  const [mic, setMicState] = useState(false);
  const [draft, setDraft] = useState('');
  const [hearing, setHearing] = useState(false); // the microphone is on
  const [micProblem, setMicProblem] = useState('');

  // The call runs outside React’s render cycle, so its live values sit in one ref.
  const live = useRef({ socket: null, run: 0, speech: null, stopMic: null, timer: 0, stage: 'consent', phase: 'lobby', sound: true, mic: false, summary: null, finished: false, caseFile: null, more: false, performance: null }).current;

  const patch = useCallback((change) => {
    if (change.phase) live.phase = change.phase;
    if (change.stage) live.stage = change.stage;
    setState((old) => ({ ...old, ...change }));
  }, [live]);

  const stopMic = useCallback(() => {
    live.stopMic?.();
    live.stopMic = null;
    setHearing(false);
  }, [live]);

  /** Silences whatever is happening. Any line still queued is dropped. */
  const hush = useCallback(() => {
    live.run += 1;
    clearTimeout(live.timer);
    live.speech?.cancel();
    live.speech = null;
    stopMic();
  }, [live, stopMic]);

  const transmit = useCallback((message) => {
    if (live.socket?.readyState === WebSocket.OPEN) live.socket.send(JSON.stringify(message));
  }, [live]);

  const send = useCallback((text) => {
    const words = text.trim();
    if (!words) return;
    hush();
    setDraft('');
    setState((old) => ({ ...old, lines: [...old.lines, { id: old.lines.length, speaker: 'you', text: words }] }));
    patch({ phase: 'waiting', current: null });
    transmit({ type: 'say', text: words });
  }, [hush, patch, transmit]);

  const startMic = useCallback(() => {
    if (live.stopMic || !canListen) return;
    setHearing(true);
    const question = live.stage === 'question'; // the witness needs a moment to answer these
    live.stopMic = listen({
      question,
      onText: setDraft,
      onLull: (text) => question && transmit({ type: 'soon', text }),
      onDone: (text) => {
        live.stopMic = null;
        setHearing(false);
        send(text);
      },
      onError: (error) => {
        live.stopMic = null;
        live.mic = false;
        setHearing(false);
        setMicState(false);
        setMicProblem(error === 'not-allowed' ? 'Your browser blocked the microphone. You can type your answers instead.' : "The microphone isn’t available here. You can type your answers instead.");
      },
    });
  }, [live, send, transmit]);

  const perform = useCallback(async (lines, stage, more) => {
    live.run += 1;
    const { run } = live;
    patch({ stage });
    for (const line of lines) {
      setState((old) => {
        const entry = { ...line, id: old.lines.length };
        return { ...old, lines: [...old.lines, entry], current: entry };
      });
      patch({ phase: 'speaking' });
      live.speech = say(line, { sound: live.sound, witness: live.caseFile.employer.voice });
      await live.speech.done;
      if (live.run !== run) return;
    }
    if (more) return patch({ phase: 'waiting' }); // the next lines are on their way
    if (live.summary) return patch({ phase: 'ended', summary: live.summary, lines: [], current: null });
    if (stage === 'done') {
      live.finished = true; // the summary is on its way
      return patch({ phase: 'waiting', current: null });
    }
    if (stage === 'employer_testimony') {
      patch({ phase: 'pause' });
      live.timer = setTimeout(() => {
        patch({ phase: 'waiting' });
        transmit({ type: 'quiet' });
      }, TESTIMONY_PAUSE);
      return;
    }
    patch({ phase: 'yours' });
    if (live.mic) startMic();
  }, [live, patch, startMic, transmit]);

  /** `token` opens a case the visitor wrote. */
  const start = useCallback((caseFile, token) => {
    hush();
    unlock();
    live.more = false;
    live.caseFile = caseFile;
    live.socket?.close();
    live.summary = null;
    live.finished = false;
    setDraft('');
    setState({ ...NOTHING, phase: 'connecting' });
    live.phase = 'connecting';
    const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/practice?case=${caseFile.id}`);
    live.socket = socket;
    let refused = false;
    if (caseFile.own) socket.onopen = () => socket.send(JSON.stringify({ type: 'open', token }));
    socket.onmessage = ({ data }) => {
      if (live.socket !== socket) return;
      const message = JSON.parse(data);
      if (message.type === 'refused') {
        refused = true;
        patch({ phase: 'failed', problem: message.reason });
      } else if (message.type === 'lines') {
        for (const { audio } of message.lines) if (audio && live.sound) fetchClip(audio);
        const before = live.more ? live.performance : null;
        live.more = Boolean(message.more);
        if (!before) hush(); // the server can end a practice while something is still playing
        live.performance = Promise.resolve(before).then(() => live.socket === socket && perform(message.lines, message.stage, message.more));
      } else if (message.type === 'voices') {
        if (live.sound) fetchEarly(message.urls);
      } else if (message.type === 'ended') {
        live.summary = message.summary;
        if (live.finished) patch({ phase: 'ended', summary: live.summary, lines: [], current: null });
      }
    };
    socket.onclose = () => {
      if (live.socket !== socket || live.summary || refused) return;
      hush();
      patch({ phase: 'failed', problem: 'The connection dropped, so this practice ended. Your answers are cleared.', lines: [], current: null });
    };
  }, [hush, live, patch, perform]);

  /** Back to choosing a case. */
  const reset = useCallback(() => patch(NOTHING), [patch]);

  /** Jumps to the end of the line being spoken. */
  const skip = useCallback(() => live.speech?.cancel(), [live]);

  const leave = useCallback(() => {
    if (live.stage === 'done') return live.speech?.cancel();
    hush();
    transmit({ type: 'say', text: 'stop' });
  }, [hush, live, transmit]);

  const setSound = useCallback((on) => {
    live.sound = on;
    setSoundState(on);
    if (!on) live.speech?.cancel();
    else unlock();
  }, [live]);

  const setMic = useCallback((on) => {
    live.mic = on;
    setMicState(on);
    setMicProblem('');
    if (!on) stopMic();
    else if (live.phase === 'yours') startMic();
  }, [live, startMic, stopMic]);

  useEffect(() => () => {
    const { socket } = live;
    live.socket = null;
    hush();
    socket?.close();
  }, [live, hush]);

  return { ...state, sound, setSound, mic, setMic, hearing, micProblem, draft, setDraft, start, reset, send, skip, leave };
}
