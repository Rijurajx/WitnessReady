import { Check, ChevronDown, CornerDownLeft, FileCheck2 } from 'lucide-react';
import { AnimatePresence, motion, useInView } from 'motion/react';
import { useEffect, useState } from 'react';
import { CASES, latenessCase } from '../../../src/cases/index.js';
import { instantAnswer } from '../../../src/instant.js';
import { Arc } from '../components/Arc.jsx';
import { OwnInvite } from '../components/CasePicker.jsx';
import { Voice } from '../components/Voice.jsx';
import { SiteFrame } from '../components/SiteFrame.jsx';
import { Turns } from '../components/Turns.jsx';
import { Button, Glass, Rise, Speaker } from '../components/ui.jsx';
import { practiceLink } from '../lib/case.js';
import { PEOPLE } from '../lib/people.js';
import { useSectionScene } from '../lib/scene.js';

const { employer } = latenessCase;
const swap = { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -8, transition: { duration: 0.18 } } };

export function Landing() {
  return (
    <SiteFrame>
      <title>WitnessReady: practice your unemployment hearing</title>
      <Hero />
      <Moment />
      <AskWitness />
      <Cases />
      <Hearing />
      <Limits />
      <Closing />
    </SiteFrame>
  );
}

const OPENING = [
  { who: 'referee', text: 'In your own words, why did your job at Lakeside Grocery end?' },
  { who: 'you', text: 'My bus broke down. I called the store at 8:50, before my shift.' },
  { who: 'employer', text: 'On October 28 I sat Jordan down and gave a second warning.' },
  { who: 'you', text: 'We only talked about the holiday schedule that day.' },
  { who: 'referee', text: 'Do you have any questions for Ms. Carter?' },
];

function Hero() {
  const [index, setIndex] = useState(0);
  const line = OPENING[index];
  const ref = useSectionScene(PEOPLE[line.who].scene, true);
  const here = useInView(ref);
  useEffect(() => {
    if (!here) return undefined;
    const timer = setInterval(() => setIndex((i) => (i + 1) % OPENING.length), 5_200);
    return () => clearInterval(timer);
  }, [here]);
  return (
    <section className="hero wrap" ref={ref}>
      <div className="hero-words">
        <Rise as="h1">Practice your hearing before the real one</Rise>
        <Rise as="p" delay={0.12}>Rehearse an Illinois unemployment appeal out loud, with a simulated referee and an employer who remembers it differently.</Rise>
        <Rise className="actions" delay={0.24}>
          <Button to="/practice" size="large" arrow>Start practicing</Button>
          <Button size="large" look="soft" onClick={() => document.getElementById('moment').scrollIntoView({ behavior: 'smooth' })}>Try one moment</Button>
        </Rise>
      </div>
      <Glass className="hero-call" delay={0.35} aria-hidden="true">
        <div className="hero-call-top">
          <ul className="cast">
            {['guide', 'referee', 'employer', 'you'].map((who) => <li key={who} className={who === line.who ? 'is-on' : ''}>{PEOPLE[who].name}</li>)}
          </ul>
          <Voice count={5} active={index} mode="speaking" side={line.who === 'you' ? 'right' : 'left'} />
        </div>
        <div className="hero-call-line">
          <AnimatePresence mode="wait"><motion.p key={index} {...swap}>{line.text}</motion.p></AnimatePresence>
        </div>
      </Glass>
    </section>
  );
}

const CLAIM = 'Then on October 28 I sat Jordan down and gave a second warning, a verbal one, about being late.';
const OUTCOMES = {
  interrupt: {
    who: 'referee',
    text: 'Please wait. You will have your turn to respond. Go ahead, Ms. Carter.',
    turns: [{ who: 'employer', from: 0, to: 46 }, { who: 'you', from: 28, to: 46 }, { who: 'referee', from: 50, to: 64 }, { who: 'employer', from: 68, to: 100 }],
    clash: [28, 46],
    caption: 'You were both talking, so the referee had to step in.',
    note: 'The referee stops you, and Ms. Carter carries on. Afterward, the guide mentions that you spoke over her.',
  },
  wait: {
    who: 'referee',
    text: 'Thank you. Now it is your turn. How do you respond to what you just heard?',
    turns: [{ who: 'employer', from: 0, to: 60 }, { who: 'referee', from: 64, to: 78 }, { who: 'you', from: 82, to: 100 }],
    caption: 'One voice at a time. Now the floor is yours.',
    note: 'You heard everything she said, and now the referee is listening to you.',
  },
};

const TALKING = { turns: [{ who: 'employer', from: 0, to: 46 }], caption: 'Ms. Carter is still talking. What do you do?' };
const MEMORY = latenessCase.facts.find((fact) => fact.date === 'October 28');

function Moment() {
  const [choice, setChoice] = useState(null);
  const outcome = OUTCOMES[choice];
  const speaker = outcome ? outcome.who : 'employer';
  const ref = useSectionScene(PEOPLE[speaker].scene, true);
  return (
    <section className="wrap section" id="moment" ref={ref}>
      <Rise className="section-head">
        <h2>The hardest part is staying quiet</h2>
        <p>You are Jordan. You remember a chat about the holiday schedule. Then you hear this.</p>
      </Rise>
      <div className="pair">
        <Glass className="panel moment">
          <div className="moment-words" aria-live="polite">
            <AnimatePresence mode="wait">
              <motion.div key={choice ?? 'claim'} {...swap}>
                <Speaker who={PEOPLE[speaker]} />
                <blockquote>{outcome ? outcome.text : CLAIM}</blockquote>
                {outcome && <p>{outcome.note}</p>}
              </motion.div>
            </AnimatePresence>
          </div>
          <Voice count={5} active={choice ? 3 : 1} mode={choice === 'wait' ? 'listening' : 'speaking'} side={choice === 'wait' ? 'right' : 'left'} />
          <div className="actions">
            {outcome ? (
              <>
                <Button to="/practice" arrow>Do the full hearing</Button>
                <Button look="soft" onClick={() => setChoice(null)}>Hear it again</Button>
              </>
            ) : (
              <>
                <Button look="soft" onClick={() => setChoice('interrupt')}>“That’s not true!”</Button>
                <Button look="soft" onClick={() => setChoice('wait')}>Let her finish</Button>
              </>
            )}
          </div>
        </Glass>
        <div className="pair-side">
          <Glass className="panel memory" delay={0.08}>
            <h3>What you remember</h3>
            <p><time>{MEMORY.date}</time>{MEMORY.text}</p>
          </Glass>
          <Glass className="panel floor" delay={0.16}>
            <h3>Who is talking</h3>
            <Turns {...(outcome ?? TALKING)} />
          </Glass>
        </div>
      </div>
    </section>
  );
}

const SUGGESTED = [
  'Did you write down the October 28 warning?',
  'Was anyone else in the room?',
  'Did you know I called the store that morning?',
  'What did the October 6 warning say?',
];

// Short names for the pages in her file, one per written answer.
const FILE = {
  A_SECOND_WARNING_RECORD: 'Record of the second warning',
  A_OCT_28_TOPIC: 'The October 28 talk',
  A_WITNESS: 'Who was in the room',
  A_PHONE_CALL: 'Your call that morning',
  A_FIRST_WARNING: 'The October 6 warning',
  A_POLICY: 'The rule on lateness',
  A_UNKNOWN: 'Anything else: no answer today',
};

function AskWitness() {
  const [asked, setAsked] = useState(null);
  const [read, setRead] = useState([]);
  const ref = useSectionScene('employer', Boolean(asked));
  const ask = (question) => {
    const id = instantAnswer(question, employer.answers);
    if (id) setRead((before) => [...new Set([...before, id])]);
    setAsked({ question, answer: employer.answers.find((a) => a.id === id) });
  };
  const submit = (event) => {
    event.preventDefault();
    const question = new FormData(event.currentTarget).get('question').trim();
    if (question) ask(question);
  };
  return (
    <section className="wrap section" ref={ref}>
      <Rise className="section-head">
        <h2>She can only say what’s in her file</h2>
        <p>AI never makes up an accusation here. Everything Ms. Carter says was written ahead of time and carries a source label. Go ahead, question her.</p>
      </Rise>
      <div className="pair is-flipped">
        <Glass className="panel ask">
          <div className="ask-answer" aria-live="polite">
            <AnimatePresence mode="wait">
              <motion.div key={asked?.question ?? 'none'} {...swap}>
                <Speaker who={PEOPLE.employer} />
                {!asked && <blockquote>What would you like to ask me?</blockquote>}
                {asked?.answer && (
                  <>
                    <blockquote>{asked.answer.text}</blockquote>
                    <span className="source"><FileCheck2 size={16} strokeWidth={1.5} aria-hidden="true" /> From the fictional case file</span>
                  </>
                )}
                {asked && !asked.answer && (
                  <>
                    <blockquote>That one isn’t an instant match.</blockquote>
                    <p>In a practice hearing, AI picks which of her {employer.answers.length} written answers fits best. If none does, she says she has no answer today.</p>
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="chips">
            {SUGGESTED.map((question) => (
              <button key={question} type="button" className="chip" aria-pressed={asked?.question === question} onClick={() => ask(question)}>{question}</button>
            ))}
          </div>
          <form className="ask-form" onSubmit={submit}>
            <input id="ask-witness" name="question" placeholder="Or ask your own question" aria-label="Your question for Ms. Carter" maxLength={200} autoComplete="off" />
            <button className="icon-button is-solid" aria-label="Ask"><CornerDownLeft size={18} strokeWidth={1.75} /></button>
          </form>
        </Glass>
        <Glass className="panel file" delay={0.1}>
          <h3>Her whole file</h3>
          <p>{employer.answers.length} answers, all written ahead of time. She has nothing else to say.</p>
          <ol>
            {employer.answers.map(({ id }) => {
              const open = asked?.answer?.id === id;
              return (
                <li key={id} className={open ? 'is-open' : ''} aria-current={open || undefined}>
                  {open && <motion.span layoutId="file-page" className="file-page" transition={{ type: 'spring', stiffness: 320, damping: 22 }} />}
                  <span>{FILE[id]}</span>
                  {read.includes(id) && <Check size={17} strokeWidth={2} aria-label="Asked" />}
                </li>
              );
            })}
          </ol>
        </Glass>
      </div>
    </section>
  );
}

function Cases() {
  const ref = useSectionScene('manager');
  return (
    <section className="wrap section" id="cases" ref={ref}>
      <Rise className="section-head">
        <h2>Pick a story, or bring your own</h2>
        <p>Each made-up case has its own facts, and an employer who tells it differently.</p>
      </Rise>
      <div className="stories">
        {CASES.map(({ id, title, summary, employer: { name } }, i) => (
          <Glass key={id} className="tile story" delay={i * 0.07}>
            <h3>{title}</h3>
            <p>{summary} You’ll face {name}.</p>
            <Button to={practiceLink(id)} look="soft" size="small" aria-label={`Practice this case: ${title}`}>Practice this case</Button>
          </Glass>
        ))}
      </div>
      <OwnInvite own={{ status: 'none' }} heading="h2" />
    </section>
  );
}

const WALK = [
  { who: 'guide', title: 'Choose a case', text: 'Pick one of three made-up cases, or describe your own and approve every line. The guide reads you the facts.', line: 'You called the store at 8:50, before your 9:00 shift, and you arrived at 9:25.' },
  { who: 'referee', title: 'Take the oath', text: 'The simulated referee explains the rules and asks you to swear or affirm.', line: 'For practice, do you swear or affirm that your testimony will be the truth?' },
  { who: 'you', title: 'Tell your side', text: 'Why did the job end? The referee follows up, and then the employer gets one question for you.', line: 'In your own words, why did your job at Lakeside Grocery end?', by: 'referee' },
  { who: 'employer', title: 'Hear the employer', text: 'Ms. Carter tells it differently. You wait for your turn.', line: employer.testimony[0].text },
  { who: 'you', title: 'Respond and ask', text: 'Answer what she said, ask up to three questions, and add a final word.', line: 'Do you have any questions for Ms. Carter? You may ask up to three, one at a time.', by: 'referee' },
  { who: 'guide', title: 'Get feedback, try again', text: 'The guide points to your own words, says what was clear or unclear, and offers a second try.', line: 'Would you like to try your response to the employer again?' },
];

function Hearing() {
  const [step, setStep] = useState(0);
  const { who, title, text, line, by = who } = WALK[step];
  const ref = useSectionScene(PEOPLE[who].scene, true);
  return (
    <section className="wrap section" id="hearing" ref={ref}>
      <Rise className="section-head is-wide">
        <h2>One hearing, start to finish</h2>
        <p>Slide along the call to see who speaks and what happens.</p>
      </Rise>
      <Glass className="walk">
        <header><Speaker who={PEOPLE[who]} /><span>{step + 1} of {WALK.length}</span></header>
        <Arc steps={WALK.map((s) => s.title)} value={step} onChange={setStep} label="Part of the hearing" />
        <div className="walk-words" aria-live="polite">
          <AnimatePresence mode="wait">
            <motion.div key={step} {...swap}>
              <div><h3>{title}</h3><p>{text}</p></div>
              <figure className="heard"><figcaption>You’ll hear</figcaption><Speaker who={PEOPLE[by]} /><blockquote>{line}</blockquote></figure>
            </motion.div>
          </AnimatePresence>
        </div>
      </Glass>
      <p className="under">Speak or type your answers. Say “repeat” to hear something again, or “stop” to leave at any time.</p>
    </section>
  );
}

const PROMISES = [
  ["It won’t tell you what to say", 'Feedback is about how clearly you spoke: order, dates, and whether you answered the question.'],
  ["It won’t predict your result", 'No scores, no odds, and no opinion on whether a case is strong.'],
  ["It won’t invent accusations", 'AI only picks from written lines. In a case you write yourself, the employer testifies only to what you approved.'],
  ["It won’t save your words", 'WitnessReady clears your answers when the practice ends. A case you write is kept for about two days, or until you delete it. An account only keeps the case, dates, times and counts.'],
];

const FAQ = [
  ['Is this legal advice?', 'No. WitnessReady is a practice tool, and no lawyer has reviewed it yet. For advice about a real case, talk to a lawyer or a legal aid office.'],
  ['Is this the state, or a real hearing?', 'No. It is not connected to any state agency. The guide, the referee and the employer are all simulated, and their voices are AI.'],
  ['Can I practice my own case?', 'Yes. Describe what happened and what the employer says, then check and approve each line. Leave out names and ID numbers. If you mark the case as real, we don’t send it to Google Gemini.'],
  ['Do I need an account?', 'No. You can practice as a guest. An account adds a history of when you practiced and for how long.'],
  ['Where do my answers go?', 'Our server keeps them in memory during the practice, then clears them. Unless you marked your case as real, some are sent to Google Gemini to pick the referee’s follow-up, the employer’s reply and your feedback, and on its free tier Google may use them to improve its products. If you use the microphone, your browser may send the audio to its maker to turn it into text.'],
  ['Does it work for other states?', 'Not yet. The practice follows an Illinois unemployment appeal.'],
];

function Limits() {
  const ref = useSectionScene('desk');
  return (
    <section className="wrap section" ref={ref}>
      <Rise className="section-head"><h2>What it won’t do</h2></Rise>
      <div className="tiles">
        {PROMISES.map(([title, text], i) => <Glass key={title} className="tile" delay={i * 0.07}><h3>{title}</h3><p>{text}</p></Glass>)}
      </div>
      <Glass className="faq">
        <h2 className="sr-only">Before you start</h2>
        {FAQ.map(([question, answer]) => (
          <details key={question} name="faq">
            <summary>{question}<ChevronDown size={20} strokeWidth={1.5} aria-hidden="true" /></summary>
            <p>{answer}</p>
          </details>
        ))}
      </Glass>
    </section>
  );
}

function Closing() {
  const ref = useSectionScene('caller', true);
  return (
    <section className="wrap closing" ref={ref}>
      <Rise as="h2">Your first hearing shouldn’t be the real one</Rise>
      <Rise className="actions" delay={0.1}><Button to="/practice" size="large" arrow>Start practicing</Button><span>Free, no account needed.</span></Rise>
    </section>
  );
}
