/** Everyone on the call. `rgb` colors the orb; `className` colors text and dots. */
export const PEOPLE = {
  guide: { name: 'Practice guide', className: 'is-guide', rgb: [176, 196, 255] },
  referee: { name: 'Referee', className: 'is-referee', rgb: [104, 118, 255] },
  employer: { name: 'Ms. Carter', className: 'is-employer', rgb: [255, 145, 82] },
  you: { name: 'You', className: 'is-you', rgb: [214, 246, 92] },
};

export const STAGES = [
  { id: 'consent', name: 'Welcome', who: 'guide' },
  { id: 'briefing', name: 'Your story', who: 'guide' },
  { id: 'oath', name: 'The oath', who: 'referee' },
  { id: 'account', name: 'Your account', who: 'referee' },
  { id: 'follow_up', name: 'Follow-up', who: 'referee' },
  { id: 'warnings', name: 'Warnings', who: 'referee' },
  { id: 'employer_testimony', name: "Employer’s side", who: 'employer' },
  { id: 'response', name: 'Your response', who: 'referee' },
  { id: 'question', name: 'Your question', who: 'employer' },
  { id: 'retry', name: 'Feedback', who: 'guide' },
  { id: 'retry_answer', name: 'Second try', who: 'referee' },
];
export const stageName = (id) => STAGES.find((stage) => stage.id === id)?.name ?? id;
