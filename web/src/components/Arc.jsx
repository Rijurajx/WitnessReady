import { motion, useSpring, useTransform } from 'motion/react';
import { useEffect, useId, useState } from 'react';

// The arc is part of a wide circle, drawn in a 1000 by 250 box.
const RADIUS = 1050;
const height = (x) => 62 + RADIUS - Math.sqrt(RADIUS ** 2 - (x - 500) ** 2);
const TICKS = Array.from({ length: 73 }, (_, i) => {
  const x = 50 + i * 12.5;
  const long = Math.abs(Math.sin(i * 0.9) * Math.sin(i * 0.37 + 1)) * 38;
  return { x, long: i % 12 === 0 ? 46 : 7 + long };
});

/** Drag along the arc to move through `steps`. The ticks look like a voice, and light up as you pass them. */
export function Arc({ steps, value, onChange, label }) {
  const id = useId();
  const at = (step) => 50 + (step / (steps.length - 1)) * 900;
  const [x, setX] = useState(at(value));
  const smooth = useSpring(at(value), { stiffness: 260, damping: 17 });
  const y = useTransform(smooth, (v) => height(Math.min(990, Math.max(10, v))));
  useEffect(() => {
    smooth.set(at(value));
    setX(at(value));
  }, [value, smooth]);
  const line = `M0 ${height(0)} A${RADIUS} ${RADIUS} 0 0 1 1000 ${height(1000)}`;
  return (
    <div className="arc">
      <svg viewBox="0 0 1000 210" aria-hidden="true">
        {TICKS.map((tick) => {
          const base = height(tick.x) - 14;
          return <line key={tick.x} x1={tick.x} x2={tick.x} y1={base} y2={base - tick.long} className={tick.x <= x + 1 ? 'is-lit' : ''} />;
        })}
        <path d={line} className="arc-shade" />
        <path d={line} className="arc-line" />
        {steps.map((step, i) => <circle key={step} cx={at(i)} cy={height(at(i))} r="4" className="arc-stop" />)}
        <motion.g style={{ x: smooth, y }}>
          <circle r="25" className="arc-halo" />
          <circle r="11" fill="#fff" />
        </motion.g>
      </svg>
      <input
        id={id}
        type="range"
        min="0"
        max={steps.length - 1}
        step="1"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label={label}
        aria-valuetext={steps[value]}
      />
    </div>
  );
}
