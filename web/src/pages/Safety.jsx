import { SiteFrame } from '../components/SiteFrame.jsx';
import { Button, Glass, Rise } from '../components/ui.jsx';
import { useScene } from '../lib/scene.js';

const DATA = [
  ['What you say or type', 'In server memory until the practice ends', 'Never saved by WitnessReady'],
  ['A case you write', 'The same database, not linked to your account. Anyone with its six-digit code can practice it by phone', 'Until you delete it, or about two days'],
  ['Text sent to Google Gemini', "If a case isn’t marked as real: its description, your answers and your questions, to draft the case, pick a follow-up, choose the witness’s reply or pick feedback. Spoken questions may be sent when you pause, just before they’re submitted", 'We ask Gemini not to store it in its history. On the free tier, Google may still use it to improve its products'],
  ['Your microphone', 'Your browser turns speech into text, and may use its own online service', "Depends on your browser. WitnessReady’s server only receives text"],
  ['Account details', 'Our online database, run by Turso: name, username, email, and a scrambled version of your password', 'Until you delete your account'],
  ['Email code', 'Brevo, a mail service, gets your email address to deliver your sign-up code', 'WitnessReady deletes an unfinished sign-up after it expires. Brevo keeps its own delivery records'],
  ['Google sign-in', 'If you choose it, Google tells us your name, email and a Google account number', 'Until you delete your account. We never see your Google password'],
  ['An invite link', 'If you open one: a random number in a cookie, and how many practices it has used', 'About 60 days'],
  ['Practice history', 'The same database: case, date, length, parts reached, and how often you spoke over the witness', 'Until you delete it. Guests have none'],
];

const RULES = [
  ['The employer can only say written lines', "Every sentence the employer speaks was written before the call. In a case you write, you approve each one first. Built-in rules answer common questions, and AI may choose between the written answers. It can’t write new ones."],
  ['Every line has a source', 'Each employer line is labeled with where it came from. Code blocks any line that has no label.'],
  ['Real cases stay away from Gemini', 'If you mark a case as real, built-in rules draft it and run the hearing, and your browser’s own voice reads your words. Code stops them from reaching Gemini.'],
  ["The referee can’t add facts", "Every follow-up question was written before the call. AI only picks the one that fits, and none of them brings up a date, time or number."],
  ['Feedback has to quote you', "Each point comes with your exact words. The comments were written ahead of time, without legal advice or predictions, and AI only picks which ones fit."],
];

export function Safety() {
  useScene('desk');
  return (
    <SiteFrame>
      <title>Safety and privacy | WitnessReady</title>
      <div className="wrap article">
        <Rise className="section-head">
          <h1>Practice should never make things worse</h1>
          <p>People arrive here worried about money. These are the limits we built in, and exactly what happens to your words.</p>
        </Rise>
        <section>
          <Rise as="h2">Rules the code enforces</Rise>
          <div className="tiles">
            {RULES.map(([title, text], i) => (
              <Glass key={title} className="tile" delay={(i % 2) * 0.08}><h3>{title}</h3><p>{text}</p></Glass>
            ))}
          </div>
        </section>
        <section>
          <Rise as="h2">What happens to your information</Rise>
          <Glass className="table-card">
            <table>
              <thead><tr><th scope="col">Information</th><th scope="col">Where it goes</th><th scope="col">How long</th></tr></thead>
              <tbody>
                {DATA.map(([what, where, long]) => (
                  <tr key={what}><th scope="row">{what}</th><td data-label="Where it goes">{where}</td><td data-label="How long">{long}</td></tr>
                ))}
              </tbody>
            </table>
          </Glass>
        </section>
        <section>
          <Glass className="panel notice">
            <h2>What this is not</h2>
            <p>WitnessReady is not a law firm, a lawyer or a state agency. No lawyer has reviewed the practice yet, and real hearings can go differently. Never share real names, your Social Security number or your claimant ID here. For advice about a real appeal, contact a lawyer or legal aid office.</p>
            <Button to="/practice" arrow>Practice with a made-up case</Button>
          </Glass>
        </section>
      </div>
    </SiteFrame>
  );
}
