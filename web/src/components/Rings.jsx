import { useEffect, useRef } from 'react';

const BOTTOM = 212;
const WIDTH = 104;
const PACE = {
  idle: { sway: 0.012, speed: 1.1 },
  speaking: { sway: 0.085, speed: 6.4 },
  listening: { sway: 0.03, speed: 2.2 },
  thinking: { sway: 0.05, speed: 3.6 },
};

/**
 * A voice drawn as rings resting on a table. There is one ring per part of the hearing,
 * and the bold one is where you are. The rings bounce while someone speaks.
 */
export function Rings({ count = 6, active = 0, mode = 'idle', label }) {
  const ref = useRef(null);
  const live = useRef({});
  live.current = { active, mode };
  useEffect(() => {
    const svg = ref.current;
    const rings = [...svg.querySelectorAll('ellipse')];
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const state = rings.map(() => ({ height: 0, push: 0, weight: 0 }));
    let sway = 0.01;
    let phase = 0;
    let last = performance.now();
    let frame = 0;
    let visible = true;
    const tick = (now) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const pace = PACE[live.current.mode];
      sway += (pace.sway - sway) * Math.min(1, dt * 5);
      phase += dt * pace.speed;
      rings.forEach((ring, i) => {
        const s = state[i];
        const share = count === 1 ? 1 : i / (count - 1);
        const calm = 7 + 97 * share ** 1.25;
        const wave = Math.sin(phase + i * 0.75) + Math.sin(phase * 1.7 + i * 1.3) * 0.6;
        const goal = calm * (1 + (still.matches ? 0 : wave * sway)) + (still.matches ? 0 : wave * sway * 22);
        // A loose spring gives every change a little bounce.
        if (still.matches) s.height = goal;
        else {
          s.push += ((goal - s.height) * 130 - s.push * 9) * dt;
          s.height += s.push * dt;
        }
        s.weight += ((i === live.current.active ? 1 : 0) - s.weight) * (still.matches ? 1 : Math.min(1, dt * 9));
        const height = Math.max(3, s.height);
        ring.setAttribute('ry', height.toFixed(2));
        ring.setAttribute('cy', (BOTTOM - height).toFixed(2));
        ring.setAttribute('stroke-width', (1 + s.weight * 4.2).toFixed(2));
        ring.setAttribute('stroke-opacity', (0.34 + s.weight * 0.66).toFixed(2));
      });
      if (visible) frame = requestAnimationFrame(tick);
    };
    const bounce = () => state.forEach((s, i) => (s.push += 190 * (i % 2 ? 1 : -1)));
    const watch = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(frame);
      last = performance.now();
      if (visible) frame = requestAnimationFrame(tick);
    });
    watch.observe(svg);
    svg.addEventListener('pointerenter', bounce);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      svg.removeEventListener('pointerenter', bounce);
    };
  }, [count]);
  return (
    <svg ref={ref} className="rings" viewBox="0 -14 220 234" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {Array.from({ length: count }, (_, i) => <ellipse key={i} cx="110" cy="200" rx={WIDTH} ry="10" fill="none" stroke="#fff" />)}
    </svg>
  );
}
