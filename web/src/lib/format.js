export function clock(ms) {
  const seconds = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
export const day = (time) => new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const dayAndTime = (time) =>
  new Date(time).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
