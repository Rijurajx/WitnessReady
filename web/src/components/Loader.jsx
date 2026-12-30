import { Voice } from './Voice.jsx';

/** Three bubbles that hop. */
export const Dots = ({ label = 'Loading' }) => (
  <span className="dots" role="status">
    <i /><i /><i />
    <span className="sr-only">{label}</span>
  </span>
);

export const PageLoader = () => (
  <div className="center-stage page-loader" role="status">
    <Voice count={5} active={2} mode="thinking" />
    <span className="sr-only">Loading</span>
  </div>
);

export const Skeleton = ({ height = 20, width = '100%', radius }) => (
  <span className="skeleton" style={{ height, width, borderRadius: radius }} aria-hidden="true" />
);
