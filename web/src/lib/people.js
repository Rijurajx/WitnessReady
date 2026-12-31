/** Everyone on the call. `scene` is what appears behind the glass; `className` tints their name. */
export const PEOPLE = {
  guide: { name: 'Practice guide', className: 'is-guide', scene: 'desk' },
  referee: { name: 'Referee', className: 'is-referee', scene: 'referee' },
  employer: { name: 'Ms. Carter', className: 'is-employer', scene: 'employer' },
  you: { name: 'You', className: 'is-you', scene: 'caller' },
};

/** The same people, with this case's witness. */
export const castFor = ({ employer: { name, voice } }) => ({
  ...PEOPLE,
  employer: { ...PEOPLE.employer, name, scene: voice === 'man' ? 'manager' : 'employer' },
});

export const STAGES = [
  { id: 'consent', name: 'Welcome', who: 'guide' },
  { id: 'briefing', name: 'Your story', who: 'guide' },
  { id: 'oath', name: 'The oath', who: 'referee' },
  { id: 'account', name: 'Your account', who: 'referee' },
  { id: 'follow_up', name: 'Follow-up', who: 'referee' },
  { id: 'key_question', name: 'Key question', who: 'referee' },
  { id: 'cross_question', name: 'Employer’s question', who: 'employer' },
  { id: 'employer_testimony', name: 'Employer’s side', who: 'employer' },
  { id: 'response', name: 'Your response', who: 'referee' },
  { id: 'question', name: 'Your questions', who: 'employer' },
  { id: 'closing', name: 'Final word', who: 'referee' },
  { id: 'retry', name: 'Feedback', who: 'guide' },
  { id: 'retry_answer', name: 'Second try', who: 'referee' },
];
export const stageName = (id) => STAGES.find((stage) => stage.id === id)?.name ?? id;
