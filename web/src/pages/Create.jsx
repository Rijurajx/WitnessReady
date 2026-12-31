import { Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { QUESTIONS } from '../../../src/cases/own.js';
import { Dictate } from '../components/Dictate.jsx';
import { PageLoader } from '../components/Loader.jsx';
import { Area, Button, Choice, Field, FormError, Glass, Logo, Rise } from '../components/ui.jsx';
import { useAccount } from '../lib/account.jsx';
import { api } from '../lib/api.js';
import { saveOwn, useOwn } from '../lib/own.js';
import { useScene } from '../lib/scene.js';

const BLANK = { real: null, ended: null, voice: 'woman', role: '', happened: '', employerSays: '' };
const NO_ANSWERS = { written: '', seen: '', rule: '', told: '' };
let nextKey = 0;
const keyed = (line) => ({ ...line, key: (nextKey += 1) });

export function Create() {
  const { user } = useAccount();
  const [params] = useSearchParams();
  const own = useOwn();
  const editing = params.has('edit');
  const [form, setForm] = useState(BLANK);
  const [draft, setDraft] = useState(null);
  useEffect(() => {
    if (!editing || own.status !== 'ready') return;
    const { facts, claims, answers, ...basics } = own.draft;
    setForm((old) => ({ ...old, ...basics }));
    setDraft({ facts: facts.map(keyed), claims: claims.map((text) => keyed({ text })), answers: { ...NO_ANSWERS, ...answers } });
  }, [editing, own.status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [Boolean(draft)]); // eslint-disable-line react-hooks/exhaustive-deps
  if (editing && !draft && ['waiting', 'loading'].includes(own.status)) return <PageLoader />;
  return (
    <div className="room">
      <title>Create your case | WitnessReady</title>
      <header className="room-bar wrap"><Logo to={user ? '/dashboard' : '/'} /></header>
      <main className="wrap create">
        {draft ? <Check form={form} draft={draft} setDraft={setDraft} /> : <Describe form={form} setForm={setForm} onDraft={setDraft} />}
      </main>
    </div>
  );
}

const useAction = (action) => {
  const [state, setState] = useState({ busy: false, error: '', fields: {} });
  const run = async (event) => {
    event.preventDefault();
    if (state.busy) return;
    setState({ busy: true, error: '', fields: {} });
    try {
      await action();
      setState({ busy: false, error: '', fields: {} });
    } catch (problem) {
      setState({ busy: false, error: problem.message, fields: problem.fields ?? {} });
    }
  };
  return { ...state, run };
};

function Describe({ form, setForm, onDraft }) {
  useScene('caller');
  const set = (name) => (value) => setForm((old) => ({ ...old, [name]: value }));
  const { busy, error, fields, run } = useAction(async () => {
    const { facts, claims, by } = await api('POST', '/cases/draft', form);
    onDraft({ by, facts: facts.map(keyed), claims: claims.map(keyed), answers: NO_ANSWERS });
  });
  return (
    <>
      <Rise className="section-head"><h1>Create your case</h1><p>Describe it in your own words. You’ll check every line before you practice.</p></Rise>
      <form className="pair" onSubmit={run} noValidate>
        <Glass className="panel create-form">
          <Choice
            legend="Is this a real case?"
            value={form.real}
            onChange={set('real')}
            error={fields.real}
            options={[[false, 'It’s made up, or I changed the details'], [true, 'It’s real']]}
          />
          {form.real !== null && (
            <p className="note" role="status">
              {form.real
                ? 'We won’t send this case to Google Gemini. Built-in rules sort your words and run the hearing, so replies are simpler.'
                : 'Google Gemini drafts this case and helps run the hearing. Google may read and use what you write, so don’t put anything real here.'}
            </p>
          )}
          <Choice legend="How did the job end?" value={form.ended} onChange={set('ended')} error={fields.ended} options={[['fired', 'I was fired'], ['quit', 'I quit']]} />
          <Area label="What happened?" hint="Give dates if you know them. Use roles, not names." value={form.happened} onChange={set('happened')} error={fields.happened} maxLength={3000} rows={6} />
          <Area label="What does the employer say?" hint="Your letter or notice may tell you. Otherwise, write what you expect to hear." value={form.employerSays} onChange={set('employerSays')} error={fields.employerSays} maxLength={2000} rows={4} />
          <div className="field-pair">
            <Field label="Who will speak for them?" name="role" placeholder="Store manager" value={form.role} onChange={(event) => set('role')(event.target.value)} maxLength={60} error={fields.role} autoComplete="off" />
            <Choice legend="Their voice" value={form.voice} onChange={set('voice')} options={[['woman', 'Woman'], ['man', 'Man']]} />
          </div>
          <FormError>{error}</FormError>
          <Button type="submit" size="large" busy={busy} arrow>Draft my case</Button>
        </Glass>
        <div className="pair-side">
          <Glass className="panel" delay={0.08}>
            <h2>Leave these out</h2>
            <ul className="points">
              <li><h3>Names</h3><p>Write “my manager” or “a coworker”. In the hearing, the witness is called Morgan.</p></li>
              <li><h3>Numbers that identify you</h3><p>Social Security, claimant and docket numbers, phone numbers and email addresses.</p></li>
              <li><h3>Anything you wouldn’t say on a call</h3><p>If you use the microphone, your browser may send the audio to its maker.</p></li>
            </ul>
          </Glass>
          <Glass className="panel" delay={0.16}>
            <h2>What you’ll get</h2>
            <p className="create-aside">A practice hearing with your facts and the employer’s side as you describe it. It won’t give legal advice, judge your case or suggest what to say. No lawyer has reviewed it.</p>
          </Glass>
        </div>
      </form>
    </>
  );
}

function Check({ form, draft, setDraft }) {
  useScene('desk');
  const navigate = useNavigate();
  const [sure, setSure] = useState(false);
  const { facts, claims, answers, by } = draft;
  const change = (list, key, patch) => setDraft((old) => ({ ...old, [list]: old[list].map((line) => (line.key === key ? { ...line, ...patch } : line)) }));
  const remove = (list, key) => setDraft((old) => ({ ...old, [list]: old[list].filter((line) => line.key !== key) }));
  const add = (list, line) => setDraft((old) => ({ ...old, [list]: [...old[list], keyed(line)] }));
  const { busy, error, fields, run } = useAction(async () => {
    const { real, ended, role, voice } = form;
    await saveOwn({ real, ended, role, voice, facts: facts.map(({ date, text }) => ({ date, text })), claims: claims.map(({ text }) => text), answers });
    navigate('/practice?case=own');
  });
  const witness = form.voice === 'man' ? 'Mr. Morgan' : 'Ms. Morgan';
  return (
    <>
      <Rise className="section-head">
        <h1>Check every line</h1>
        <p>{by === 'ai' ? 'AI drafted this from your description, and it can get things wrong.' : by ? 'These are your own words, sorted into place.' : 'Change anything you like.'} Fix whatever isn’t right.</p>
      </Rise>
      <form onSubmit={run} noValidate>
        <div className="pair is-even">
          <Glass as="section" className="panel">
            <header className="panel-head"><h2>What you know</h2></header>
            <ol className="edit-lines">
              {facts.map(({ key, date, text, quote }, i) => (
                <li key={key}>
                  <div className="edit-top">
                    <input value={date} onChange={(event) => change('facts', key, { date: event.target.value })} placeholder="Date, if you know it" aria-label={`Date of fact ${i + 1}`} maxLength={40} />
                    <button type="button" className="icon-button" onClick={() => remove('facts', key)} aria-label={`Remove fact ${i + 1}`} title="Remove"><X size={17} strokeWidth={1.5} /></button>
                  </div>
                  <textarea value={text} onChange={(event) => change('facts', key, { text: event.target.value })} aria-label={`Fact ${i + 1}`} maxLength={300} rows={2} />
                  {quote && <small>You wrote: “{quote}”</small>}
                </li>
              ))}
            </ol>
            <FormError>{fields.facts}</FormError>
            <Button look="soft" onClick={() => add('facts', { date: '', text: '' })}><Plus size={17} aria-hidden="true" /> Add a fact</Button>
          </Glass>
          <Glass as="section" className="panel" delay={0.08}>
            <header className="panel-head"><h2>What {witness} will say</h2></header>
            <p className="create-aside">Write each line the way the employer would say it.</p>
            <ol className="edit-lines">
              {claims.map(({ key, text, quote }, i) => (
                <li key={key}>
                  <div className="edit-top">
                    <span>Line {i + 1}</span>
                    <button type="button" className="icon-button" onClick={() => remove('claims', key)} aria-label={`Remove line ${i + 1}`} title="Remove"><X size={17} strokeWidth={1.5} /></button>
                  </div>
                  <textarea value={text} onChange={(event) => change('claims', key, { text: event.target.value })} aria-label={`Employer line ${i + 1}`} maxLength={300} rows={2} />
                  {quote && <small>You wrote: “{quote}”</small>}
                </li>
              ))}
            </ol>
            <FormError>{fields.claims}</FormError>
            {claims.length < 5 && <Button look="soft" onClick={() => add('claims', { text: '' })}><Plus size={17} aria-hidden="true" /> Add a line</Button>}
          </Glass>
        </div>
        <Glass as="section" className="panel create-answers" delay={0.12}>
          <header className="panel-head"><h2>If you ask a question</h2></header>
          <p className="create-aside">How would the employer answer these? Leave one blank and {witness} will have no answer to it.</p>
          <div className="field-pair">
            {Object.entries(QUESTIONS).map(([name, { ask }]) => (
              <Field key={name} label={ask} name={name} value={answers[name]} onChange={(event) => setDraft((old) => ({ ...old, answers: { ...old.answers, [name]: event.target.value } }))} maxLength={300} autoComplete="off" />
            ))}
          </div>
          <FormError>{fields.answers}</FormError>
        </Glass>
        <Glass className="panel create-approve" delay={0.16}>
          <label className="tick"><input type="checkbox" checked={sure} onChange={(event) => setSure(event.target.checked)} /><span>I checked every line, and there are no real names or ID numbers in it.</span></label>
          <FormError>{error}</FormError>
          <div className="actions">
            <Button type="submit" size="large" busy={busy} disabled={!sure} arrow>Approve and save</Button>
            {by && <Button look="soft" size="large" onClick={() => setDraft(null)}>Back to my description</Button>}
          </div>
          <p className="fine">Saved for two days, then deleted. You can delete it sooner.</p>
        </Glass>
      </form>
    </>
  );
}
