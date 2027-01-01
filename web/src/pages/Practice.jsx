import { ArrowUp, FolderOpen, LogOut, MessagesSquare, Mic, MicOff, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { CasePicker, Facts, OwnInvite } from '../components/CasePicker.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { Dots } from '../components/Loader.jsx';
import { Voice } from '../components/Voice.jsx';
import { useToast } from '../components/Toast.jsx';
import { Button, Glass, Logo, Speaker } from '../components/ui.jsx';
import { useAccount } from '../lib/account.jsx';
import { OwnTools } from '../components/OwnTools.jsx';
import { fetchWelcome } from '../lib/audio.js';
import { useCase } from '../lib/case.js';
import { clock } from '../lib/format.js';
import { practices, useInvite } from '../lib/invite.js';
import { STAGES, castFor } from '../lib/people.js';
import { usePractice } from '../lib/practice.js';
import { useScene } from '../lib/scene.js';
import { canListen } from '../lib/speech.js';
import { UsedUp } from './Invite.jsx';

export function Practice() {
  const practice = usePractice();
  const { id, own, caseFile, choose } = useCase();
  const start = () => practice.start(caseFile, own.token);
  const { phase } = practice;
  const view = phase === 'lobby' || phase === 'ended' || phase === 'failed' ? phase : 'live';
  const invite = useInvite(view !== 'live' && view);
  return (
    <div className="room">
      <title>Practice room | WitnessReady</title>
      {/* Views switch without a fade: fading a parent would turn off the frosted glass inside it. */}
      {view === 'lobby' && <Lobby practice={practice} start={start} id={id} own={own} caseFile={caseFile} choose={choose} invite={invite} />}
      {view === 'live' && <Live practice={practice} caseFile={caseFile} />}
      {view === 'ended' && <Ended practice={practice} start={start} invite={invite} />}
      {view === 'failed' && <Failed practice={practice} start={start} invite={invite} />}
    </div>
  );
}

function Lobby({ practice, start, id, own, caseFile, choose, invite }) {
  useScene('caller', true);
  const { user } = useAccount();
  useEffect(() => {
    fetchWelcome(id === 'own');
  }, [id]);
  const begin = (mic) => {
    practice.setMic(mic);
    start();
  };
  if (invite?.left === 0) return <NoneLeft total={invite.total} />;
  return (
    <>
      <header className="room-bar wrap"><Logo to={user ? '/dashboard' : '/'} /></header>
      <main className="lobby wrap">
        <CasePicker chosen={id} onChoose={choose} />
        {!caseFile && <OwnInvite own={own} />}
        {caseFile && <><Glass className="panel lobby-words">
          <h1>{caseFile.own ? caseFile.title : `You are ${caseFile.player.name}`}</h1>
          <p>{caseFile.setting} {!caseFile.own && 'Learn the facts, then tell the referee what happened.'}</p>
          <div className="actions">
            {canListen && <Button size="large" onClick={() => begin(true)}><Mic size={18} aria-hidden="true" /> Speak my answers</Button>}
            <Button look={canListen ? 'soft' : 'solid'} size="large" onClick={() => begin(false)}>Type my answers</Button>
          </div>
          {caseFile.own && <OwnTools own={own} />}
          <p className="fine">
            {invite && `You have ${practices(invite.left)} left in your invite. `}
            {caseFile.real
              ? 'You marked this case as real, so we don’t send it or your answers to Google Gemini. Leave out names and ID numbers.'
              : `${caseFile.own ? 'Leave out real names and details.' : `Stick to ${caseFile.player.first}’s story and leave out your real details.`} Your answers go to Google Gemini, which may use them to improve its products.`}
            {canListen && ' Your browser may send microphone audio to its maker.'} This is practice, not legal advice.
          </p>
        </Glass>
        <Glass as="section" className="panel lobby-facts" delay={0.12}><h2>What you know</h2><Facts caseFile={caseFile} /></Glass></>}
      </main>
    </>
  );
}

const promptsFor = (witness) => ({
  consent: 'Say yes to begin',
  briefing: 'Say ready when you are',
  oath: 'Answer the referee',
  account: 'Tell the referee what happened',
  follow_up: 'Answer the referee',
  key_question: 'Answer the referee',
  cross_question: `Answer ${witness}`,
  response: `Respond to ${witness}`,
  question: 'Ask a question, or say no',
  closing: 'Add a final word, or say no',
  retry: 'Yes to try again, or no to finish',
  retry_answer: 'Respond again',
});
// One tap for the simple moments. Nothing here suggests testimony.
const QUICK = { consent: ['Yes'], briefing: ['Ready', 'Repeat'], oath: ['Yes, I do'], question: ['No questions'], closing: ['Nothing to add'], retry: ['Yes', 'No'] };

function Live({ practice, caseFile }) {
  const people = castFor(caseFile);
  const witness = people.employer.name;
  const { phase, stage, current, lines, draft, setDraft, send, sound, setSound, mic, setMic, hearing, micProblem, skip, leave } = practice;
  const [panel, setPanel] = useState('');
  const [nudge, setNudge] = useState(false);
  const input = useRef(null);
  const toast = useToast();
  const time = useClock();
  const testifying = stage === 'employer_testimony';
  // The second statement arrives together with the referee's next question, so the stage has already moved on.
  const witnessTurn = testifying || (stage === 'response' && phase === 'speaking' && current?.speaker === 'employer');
  const yours = phase === 'yours';
  const canSend = yours || (testifying && (phase === 'speaking' || phase === 'pause'));
  // Between lines, stay with whoever spoke last.
  const last = useRef('guide');
  const speaker = yours || hearing ? 'you' : current?.speaker ?? last.current;
  useEffect(() => void (last.current = speaker), [speaker]);
  useScene(people[speaker].scene, phase === 'speaking' || yours);
  const mode = phase === 'speaking' ? 'speaking' : yours ? 'listening' : 'thinking';
  const step = Math.max(0, STAGES.findIndex((s) => s.id === (witnessTurn ? 'employer_testimony' : stage)));

  useEffect(() => {
    if (yours && !mic) input.current?.focus({ preventScroll: true });
  }, [yours, mic, stage]);
  useEffect(() => {
    if (micProblem) toast(micProblem);
  }, [micProblem, toast]);

  const submit = (event) => {
    event.preventDefault();
    if (canSend) return send(draft);
    setNudge(true);
    setTimeout(() => setNudge(false), 2_500);
  };

  let status = promptsFor(witness)[stage];
  if (phase === 'connecting') status = 'Connecting';
  else if (nudge) status = 'Hold that thought until your turn';
  else if (witnessTurn && phase !== 'waiting') status = `${witness} is testifying. Your turn comes next.`;
  else if (phase === 'speaking') status = 'Listen';
  else if (phase === 'waiting') status = 'One moment';

  return (
    <>
      <header className="room-bar">
        <div className="glass room-now">
          <span className="room-time" aria-label="Time on the call">{time}</span>
          <span>{STAGES[step].name}</span>
        </div>
        <div className="glass room-tools">
          <button type="button" className="icon-button" onClick={() => setPanel('facts')} aria-label="Your facts" title="Your facts"><FolderOpen size={19} strokeWidth={1.5} /></button>
          <button type="button" className="icon-button" onClick={() => setPanel('transcript')} aria-label="Transcript" title="Transcript"><MessagesSquare size={19} strokeWidth={1.5} /></button>
          <button type="button" className="icon-button" onClick={() => setSound(!sound)} aria-pressed={sound} aria-label="Voices" title={sound ? 'Turn voices off' : 'Turn voices on'}>{sound ? <Volume2 size={19} strokeWidth={1.5} /> : <VolumeX size={19} strokeWidth={1.5} />}</button>
          <button type="button" className="icon-button is-leave" onClick={leave} aria-label="End practice" title="End practice"><LogOut size={19} strokeWidth={1.5} /></button>
        </div>
      </header>

      <main className="call wrap">
        <Glass className="call-card">
          <Voice count={STAGES.length} active={step} mode={mode} side={speaker === 'you' ? 'right' : 'left'} label={`Part ${step + 1} of the hearing: ${STAGES[step].name}`} />
          <div className="call-words" aria-live="polite">
            <AnimatePresence mode="wait">
              {current ? (
                <motion.div key={current.id} exit={{ opacity: 0, y: -10, transition: { duration: 0.2 } }}>
                  <Speaker who={people[current.speaker]} />
                  {current.quote && <p className="said">You said: “{current.quote}”</p>}
                  <p className={`line ${current.text.length > 190 ? 'is-long' : ''}`}><Words text={current.text} /></p>
                </motion.div>
              ) : (
                <motion.div key="wait" initial={{ opacity: 0 }} animate={{ opacity: 1 }}><Dots label="Waiting for a reply" /></motion.div>
              )}
            </AnimatePresence>
          </div>
        </Glass>
      </main>

      <footer className={`dock wrap ${yours ? 'is-yours' : ''}`}>
        <div className="dock-top">
          <span className="dock-status">{status}</span>
          {phase === 'speaking' && <button type="button" className="text-button" onClick={skip}><SkipForward size={15} aria-hidden="true" /> Skip</button>}
          {yours && QUICK[stage]?.map((word) => <button key={word} type="button" className="chip" onClick={() => send(word)}>{word}</button>)}
        </div>
        <form className={`glass ${nudge ? 'is-nudged' : ''}`} onSubmit={submit}>
          {canListen && (
            <button type="button" className={`mic ${hearing ? 'is-hearing' : ''}`} onClick={() => setMic(!mic)} aria-pressed={mic} aria-label="Microphone" title={mic ? 'Turn the microphone off' : 'Turn the microphone on'}>
              <span>{mic ? <Mic size={20} /> : <MicOff size={20} />}</span>
            </button>
          )}
          <textarea
            id="answer"
            ref={input}
            rows={1}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && submit(event)}
            placeholder={hearing ? 'Listening' : yours ? 'Type what you would say' : 'Note your point'}
            aria-label="Your answer"
            maxLength={2000}
          />
          <button className={`icon-button is-solid ${testifying && canSend ? 'is-warning' : ''}`} aria-label={testifying ? 'Speak over the witness' : 'Send'} title={testifying ? 'Speak over the witness' : 'Send'} disabled={!draft.trim()}><ArrowUp size={20} /></button>
        </form>
      </footer>

      <Dialog title="Your facts" open={panel === 'facts'} onClose={() => setPanel('')}><Facts caseFile={caseFile} /></Dialog>
      <Dialog title="Transcript" open={panel === 'transcript'} onClose={() => setPanel('')}>
        <p>Only on this screen. It disappears when the practice ends.</p>
        <ul className="transcript">{lines.map((line) => <li key={line.id}><Speaker who={people[line.speaker]} />{line.quote && <p className="said">You said: “{line.quote}”</p>}<p>{line.text}</p></li>)}</ul>
      </Dialog>
    </>
  );
}

const Words = ({ text }) => text.split(' ').map((word, i) => <span key={i} style={{ animationDelay: `${Math.min(i * 45, 2_400)}ms` }}>{word} </span>);

function useClock() {
  const [start] = useState(Date.now);
  const [now, setNow] = useState(start);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  return clock(now - start);
}

const NoneLeft = ({ total }) => (
  <main className="center-stage"><Glass className="panel is-centered"><Voice count={5} active={0} /><UsedUp total={total} /></Glass></main>
);

function Ended({ practice, start, invite }) {
  const { user } = useAccount();
  const { summary } = practice;
  const usedUp = invite?.left === 0;
  useScene('caller', true);
  return (
    <main className="center-stage">
      <Glass className="panel after">
        <h1>{summary.completed ? 'You finished the hearing' : 'Practice ended'}</h1>
        <p>Your answers are cleared from this app.</p>
        <Voice count={STAGES.length} active={summary.completed ? STAGES.length - 1 : 0} />
        <dl className="figures">
          <div><dt>Length</dt><dd>{clock(summary.durationMs)}</dd></div>
          <div><dt>Spoke over the witness</dt><dd>{summary.interruptions}</dd></div>
          <div><dt>Second try</dt><dd>{summary.retried ? 'Yes' : 'No'}</dd></div>
        </dl>
        <div className="actions">
          {usedUp ? <Button to="/" size="large">Go to the home page</Button> : <><Button size="large" onClick={start}>Practice again</Button>
          <Button size="large" look="soft" onClick={practice.reset}>Choose another case</Button></>}
          {user ? <Button to={summary.id ? `/dashboard/history/${summary.id}` : '/dashboard'} look="soft" size="large">{summary.id ? 'See the details' : 'Dashboard'}</Button> : !invite && <Button to="/sign-up" look="soft" size="large">Create an account</Button>}
        </div>
        {invite && <p>{usedUp ? `That was the last practice in your invite. Thank you for trying WitnessReady.` : `You have ${practices(invite.left)} left in your invite.`}</p>}
        {!user && !invite && <p className="fine">You practiced as a guest, so this one isn’t saved. With an account, your next practices are.</p>}
      </Glass>
    </main>
  );
}

function Failed({ practice, start, invite }) {
  useScene('referee');
  if (invite?.left === 0) return <NoneLeft total={invite.total} />;
  return (
    <main className="center-stage" role="alert">
      <Glass className="panel is-centered">
        <Voice count={5} active={0} />
        <h1>The line went quiet</h1>
        <p>{practice.problem}</p>
        <div className="actions"><Button size="large" onClick={start}>Try again</Button><Button look="soft" size="large" onClick={practice.reset}>Choose a case</Button><Button to="/" look="soft" size="large">Go home</Button></div>
      </Glass>
    </main>
  );
}
