import { ChevronDown, CornerDownLeft, FileCheck2 } from 'lucide-react';
import { AnimatePresence, motion, useScroll, useTransform } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { latenessCase } from '../../../src/case.js';
import { instantAnswer } from '../../../src/instant.js';
import { Orb } from '../components/Orb.jsx';
import { SiteFrame } from '../components/SiteFrame.jsx';
import { Button, Reveal, Speaker } from '../components/ui.jsx';
import { PEOPLE } from '../lib/people.js';

const { employer } = latenessCase;

export function Landing() {
  return (
    <SiteFrame>
      <title>WitnessReady: practice your unemployment hearing</title>
      <Hero />
      <Moment />
      <AskWitness />
      <Stages />
      <Promises />
      <Questions />
      <Closing />
    </SiteFrame>
  );
}

const OPENING = [
  { who: 'referee', text: 'In your own words, why did your job at Lakeside Grocery end?' },
  { who: 'you', text: 'My bus broke down. I called the store at 8:50, before my shift.' },
  { who: 'employer', text: 'On October 28 I sat Jordan down and gave a second warning.' },
  { who: 'you', text: 'We only talked about the holiday schedule that day.' },
  { who: 'referee', text: 'Do you have a question for Ms. Carter? You may ask one.' },
];

function Hero() {
  const [index, setIndex] = useState(0);
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const lift = useTransform(scrollYProgress, [0, 1], [0, 140]);
  useEffect(() => {
    const timer = setInterval(() => setIndex((i) => (i + 1) % OPENING.length), 4_200);
    return () => clearInterval(timer);
  }, []);
  const line = OPENING[index];
  return (
    <section className="hero" ref={ref}>
      <div className="hero-words">
        <motion.h1 initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1 }}>
          Practice your hearing before the real one
        </motion.h1>
        <motion.p initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, delay: 0.12 }}>
          Rehearse an Illinois unemployment appeal out loud, with a simulated referee and an employer who remembers it differently.
        </motion.p>
        <motion.div className="actions" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, delay: 0.24 }}>
          <Button to="/practice" look="glow" size="large" arrow>Start practicing</Button>
          <Button size="large" look="glass" onClick={() => document.getElementById('moment').scrollIntoView({ behavior: 'smooth' })}>Try one moment</Button>
        </motion.div>
      </div>
      <motion.div className="hero-orb" style={{ y: lift }} initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.6 }}>
        <Orb speaker={line.who} mode="speaking" />
      </motion.div>
      <div className="hero-caption" aria-hidden="true">
        <AnimatePresence mode="wait">
          <motion.div key={index} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.25 } }}>
            <Speaker who={PEOPLE[line.who]} />
            <p>{line.text}</p>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}

const CLAIM = 'Then on October 28 I sat Jordan down and gave a second warning, a verbal one, about being late.';
const OUTCOMES = {
  interrupt: {
    who: 'referee',
    text: 'Please wait. You will have your turn to respond. Go ahead, Ms. Carter.',
    note: 'The referee stops you, and Ms. Carter carries on. Afterward, the guide mentions that you spoke over her.',
  },
  wait: {
    who: 'referee',
    text: 'Thank you. Now it is your turn. How do you respond to what you just heard?',
    note: 'You heard everything she said, and now the referee is listening to you.',
  },
};

function Moment() {
  const [choice, setChoice] = useState(null);
  const outcome = OUTCOMES[choice];
  const speaker = outcome ? outcome.who : 'employer';
  return (
    <section className="wrap section" id="moment">
      <Reveal className="section-head">
        <h2>The hardest part is staying quiet</h2>
        <p>You are Jordan. You remember a chat about the holiday schedule. Then you hear this.</p>
      </Reveal>
      <Reveal className={`moment ${PEOPLE[speaker].className}`}>
        <div className="moment-orb"><Orb speaker={speaker} mode="speaking" /></div>
        <div className="moment-words" aria-live="polite">
          <AnimatePresence mode="wait">
            <motion.div key={choice ?? 'claim'} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14, transition: { duration: 0.2 } }}>
              <Speaker who={PEOPLE[speaker]} />
              <blockquote>{outcome ? outcome.text : CLAIM}</blockquote>
              {outcome && <p className="moment-note">{outcome.note}</p>}
            </motion.div>
          </AnimatePresence>
          <div className="actions">
            {outcome ? (
              <>
                <Button to="/practice" arrow>Do the full hearing</Button>
                <Button look="glass" onClick={() => setChoice(null)}>Hear it again</Button>
              </>
            ) : (
              <>
                <Button look="glass" onClick={() => setChoice('interrupt')}>“That’s not true!”</Button>
                <Button look="glass" onClick={() => setChoice('wait')}>Let her finish</Button>
              </>
            )}
          </div>
        </div>
      </Reveal>
    </section>
  );
}

const SUGGESTED = [
  'Did you write down the October 28 warning?',
  'Was anyone else in the room?',
  'Did you know I called the store that morning?',
  'What did the October 6 warning say?',
];

function AskWitness() {
  const [asked, setAsked] = useState(null);
  const ask = (question) => {
    const id = instantAnswer(question);
    setAsked({ question, answer: employer.answers.find((a) => a.id === id) });
  };
  const submit = (event) => {
    event.preventDefault();
    const question = new FormData(event.currentTarget).get('question').trim();
    if (question) ask(question);
  };
  return (
    <section className="wrap section ask">
      <Reveal className="section-head">
        <h2>She can only say what’s in her file</h2>
        <p>AI never makes up an accusation here. Everything Ms. Carter says was written ahead of time and carries a source label. Go ahead, question her.</p>
      </Reveal>
      <Reveal className="ask-panel" delay={0.1}>
        <div className="chips">
          {SUGGESTED.map((question) => (
            <button key={question} type="button" className="chip" aria-pressed={asked?.question === question} onClick={() => ask(question)}>{question}</button>
          ))}
        </div>
        <form className="ask-form" onSubmit={submit}>
          <input id="ask-witness" name="question" placeholder="Or ask your own question" aria-label="Your question for Ms. Carter" maxLength={200} autoComplete="off" />
          <button className="icon-button is-solid" aria-label="Ask"><CornerDownLeft size={18} /></button>
        </form>
        <div className="ask-answer" aria-live="polite">
          <AnimatePresence mode="wait">
            <motion.div key={asked?.question ?? 'none'} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}>
              {!asked && <p className="muted">Her answer appears here.</p>}
              {asked?.answer && (
                <>
                  <Speaker who={PEOPLE.employer} />
                  <blockquote>{asked.answer.text}</blockquote>
                  <span className="source"><FileCheck2 size={15} aria-hidden="true" /> From the fictional case file</span>
                </>
              )}
              {asked && !asked.answer && (
                <>
                  <p className="ask-miss">That one isn’t an instant match.</p>
                  <p className="muted">In a practice hearing, AI picks which of her {employer.answers.length} written answers fits best. If none does, she says she has no answer today.</p>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </Reveal>
    </section>
  );
}

const WALK = [
  { who: 'guide', title: 'Learn the story', text: 'You play Jordan Ellis, a made-up grocery worker. The guide reads you the facts.' },
  { who: 'referee', title: 'Take the oath', text: 'The simulated referee explains the rules and asks you to swear or affirm.' },
  { who: 'you', title: 'Tell your side', text: 'Why did the job end? The referee follows up on what you left out.' },
  { who: 'employer', title: 'Hear the employer', text: 'Ms. Carter tells it differently. You wait for your turn.' },
  { who: 'you', title: 'Respond and ask', text: 'Answer what she said, then ask her one question.' },
  { who: 'guide', title: 'Get feedback, try again', text: 'The guide quotes your own words back and offers a second try.' },
];

function Stages() {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.75', 'end 0.6'] });
  return (
    <section className="wrap section stages" id="stages">
      <Reveal className="section-head stages-head">
        <h2>One hearing, start to finish</h2>
        <p>Speak or type your answers. Say “repeat” to hear something again, or “stop” to leave at any time.</p>
        <Button to="/practice" look="glass" arrow>Open the practice room</Button>
      </Reveal>
      <ol className="walk" ref={ref}>
        <motion.span className="walk-line" style={{ scaleY: scrollYProgress }} aria-hidden="true" />
        {WALK.map(({ who, title, text }) => (
          <Reveal as="li" key={title} className={PEOPLE[who].className}>
            <h3>{title}</h3>
            <p>{text}</p>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}

const PROMISES = [
  ["It won’t tell you what to say", 'Feedback is about how clearly you spoke: order, dates, and whether you answered the question.'],
  ["It won’t predict your result", 'No scores, no odds, and no opinion on whether a case is strong.'],
  ["It won’t use your real case", 'Everyone practices with the same made-up story, so keep your own details out of it.'],
  ["It won’t save your words", 'WitnessReady clears your answers when the practice ends. An account only keeps dates, times and counts.'],
];

function Promises() {
  return (
    <section className="promises">
      <div className="wrap section">
        <Reveal className="section-head">
          <h2>What it won’t do</h2>
        </Reveal>
        <div className="promise-grid">
          {PROMISES.map(([title, text], i) => (
            <Reveal key={title} className="promise" delay={i * 0.07}>
              <h3>{title}</h3>
              <p>{text}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

const FAQ = [
  ['Is this legal advice?', 'No. WitnessReady is a practice tool, and no lawyer has reviewed it yet. For advice about a real case, talk to a lawyer or a legal aid office.'],
  ['Is this the state, or a real hearing?', 'No. It is not connected to any state agency. The referee and the employer are simulated.'],
  ['Do I need an account?', 'No. You can practice as a guest. An account adds a history of when you practiced and for how long.'],
  ['Where do my answers go?', 'Our server keeps them in memory during the practice, then clears them. Some are sent to Google Gemini to pick a follow-up question or draft feedback, and on its free tier Google may use them to improve its products. If you use the microphone, your browser may send the audio to its maker to turn it into text.'],
  ['Does it work for other states?', 'Not yet. The practice follows an Illinois unemployment appeal.'],
];

function Questions() {
  return (
    <section className="wrap section faq">
      <Reveal className="section-head"><h2>Before you start</h2></Reveal>
      <Reveal className="faq-list">
        {FAQ.map(([question, answer]) => (
          <details key={question} name="faq">
            <summary>{question}<ChevronDown size={20} aria-hidden="true" /></summary>
            <p>{answer}</p>
          </details>
        ))}
      </Reveal>
    </section>
  );
}

const Closing = () => (
  <section className="closing">
    <Reveal>
      <h2>Your first hearing shouldn’t be the real one</h2>
      <Button to="/practice" look="glow" size="large" arrow>Start practicing</Button>
      <p className="muted">Free, no account needed.</p>
    </Reveal>
  </section>
);
