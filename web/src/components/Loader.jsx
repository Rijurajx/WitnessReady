/** Five dots that ripple like a voice. */
export function Dots({ label }) {
  return (
    <span className="dots" role="status">
      {Array.from({ length: 5 }, (_, i) => (
        <i key={i} style={{ animationDelay: `${i * 90}ms` }} />
      ))}
      <span className="sr-only">{label ?? 'Loading'}</span>
    </span>
  );
}

const CELLS = Array.from({ length: 49 }, (_, i) => {
  const distance = Math.hypot((i % 7) - 3, Math.floor(i / 7) - 3);
  return distance <= 3.2 ? distance : null;
});

export function PageLoader() {
  return (
    <div className="page-loader" role="status">
      <div className="matrix" aria-hidden="true">
        {CELLS.map((distance, i) => (
          <i key={i} className={distance === null ? 'is-off' : ''} style={{ animationDelay: `${(distance ?? 0) * 130}ms` }} />
        ))}
      </div>
      <span className="sr-only">Loading</span>
    </div>
  );
}

export const Skeleton = ({ height = 20, width = '100%', radius }) => (
  <span className="skeleton" style={{ height, width, borderRadius: radius }} aria-hidden="true" />
);
