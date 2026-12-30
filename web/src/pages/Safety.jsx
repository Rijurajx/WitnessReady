import { SiteFrame } from '../components/SiteFrame.jsx';
import { Button, Reveal } from '../components/ui.jsx';

const DATA = [
  ['What you say or type', 'In server memory until the practice ends', 'Never saved by WitnessReady'],
  ['Text sent to Google Gemini', "Your answers and your question, to pick a follow-up, choose the witness’s reply or draft feedback", 'We ask Gemini not to store it in its history. On the free tier, Google may still use it to improve its products'],
  ['Your microphone', 'Your browser turns speech into text, and may use its own online service', "Depends on your browser. WitnessReady’s server only receives text"],
  ['Account details', 'Name, email, and a scrambled version of your password', 'Until you delete your account'],
  ['Practice history', 'Date, length, parts reached, and how often you spoke over the witness', 'Until you delete it. Guests have none'],
];

const RULES = [
  ['The employer can only say written lines', "Every sentence Ms. Carter speaks was written before the call. Built-in rules answer common questions, and AI may choose between her written answers. It can’t write new ones."],
  ['Every line has a source', 'Each employer line is labeled with where it came from. Code blocks any line that has no label.'],
  ["The referee can’t add facts", "Follow-up questions are checked before they’re spoken. One that brings up a date, time or number nobody mentioned is replaced with a standard question."],
  ['Feedback has to quote you', "Each point must contain your exact words. Checks also block common legal-advice and prediction wording, though they can’t catch every phrasing."],
];

export function Safety() {
  return (
    <SiteFrame>
      <title>Safety and privacy | WitnessReady</title>
      <div className="wrap article">
        <Reveal className="article-head">
          <h1>Practice should never make things worse</h1>
          <p>People arrive here worried about money. These are the limits we built in, and exactly what happens to your words.</p>
        </Reveal>
        <section>
          <Reveal as="h2">Rules the code enforces</Reveal>
          <div className="rule-grid">
            {RULES.map(([title, text], i) => (
              <Reveal key={title} className="card" delay={(i % 2) * 0.08}><h3>{title}</h3><p>{text}</p></Reveal>
            ))}
          </div>
        </section>
        <section>
          <Reveal as="h2">What happens to your information</Reveal>
          <Reveal className="table-card">
            <table>
              <thead><tr><th scope="col">Information</th><th scope="col">Where it goes</th><th scope="col">How long</th></tr></thead>
              <tbody>
                {DATA.map(([what, where, long]) => (
                  <tr key={what}><th scope="row">{what}</th><td data-label="Where it goes">{where}</td><td data-label="How long">{long}</td></tr>
                ))}
              </tbody>
            </table>
          </Reveal>
        </section>
        <section className="notice">
          <Reveal>
            <h2>What this is not</h2>
            <p>WitnessReady is not a law firm, a lawyer or a state agency. No lawyer has reviewed the practice yet, and real hearings can go differently. Never share your real case, Social Security number or claimant ID here. For advice about a real appeal, contact a lawyer or legal aid office.</p>
            <Button to="/practice" arrow>Practice with the made-up case</Button>
          </Reveal>
        </section>
      </div>
    </SiteFrame>
  );
}
