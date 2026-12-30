import { useEffect, useRef } from 'react';

const [LEFT, RIGHT, TOP, BOTTOM, CORNER] = [8, 212, 8, 158, 46];
const MIDDLE = (TOP + BOTTOM) / 2;
const PACE = {
  idle: { sway: 0.05, speed: 1.2 },
  speaking: { sway: 1, speed: 7 },
  listening: { sway: 0.3, speed: 2.6 },
  thinking: { sway: 0.5, speed: 4 },
};

/** A speech bubble. `side` runs from -1 to 1 and slides the tail; `puff` swells the bubble a little. */
function bubble(side, puff) {
  const [l, r, t, b] = [LEFT - puff, RIGHT + puff, TOP - puff * 0.7, BOTTOM + puff * 0.7];
  const tail = 110 + side * 50;
  const tip = tail + side * 20;
  return `M${l + CORNER} ${t}H${r - CORNER}Q${r} ${t} ${r} ${t + CORNER}V${b - CORNER}Q${r} ${b} ${r - CORNER} ${b}H${tail + 17}Q${tail + 8} ${b + 4} ${tip + 3} ${b + 31}Q${tip} ${b + 36} ${tip - 3} ${b + 31}Q${tail - 8} ${b + 4} ${tail - 17} ${b}H${l + CORNER}Q${l} ${b} ${l} ${b - CORNER}V${t + CORNER}Q${l} ${t} ${l + CORNER} ${t}Z`;
}

/**
 * The hearing as a voice in a speech bubble. There is one bar per part of the hearing: finished parts are bright
 * and the bold one is where you are. The tail points left for everyone on the call, and right when it is you.
 */
export function Voice({ count = 6, active = 0, mode = 'idle', side = 'left', label }) {
  const ref = useRef(null);
  const live = useRef({});
  live.current = { active, mode, side };
  useEffect(() => {
    const svg = ref.current;
    const shape = svg.querySelector('path');
    const bars = [...svg.querySelectorAll('line')];
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const state = bars.map(() => ({ length: 4, push: 0, weight: 0 }));
    const tail = { at: live.current.side === 'right' ? 1 : -1, push: 0 };
    const puff = { at: 0, push: 0 };
    let sway = 0.05;
    let phase = 0;
    let last = performance.now();
    let frame = 0;
    let visible = true;
    // Loose springs give every change a little bounce.
    const spring = (s, key, goal, stiffness, damping, dt) => {
      if (still.matches) s[key] = goal;
      else {
        s.push += ((goal - s[key]) * stiffness - s.push * damping) * dt;
        s[key] += s.push * dt;
      }
    };
    const tick = (now) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const pace = PACE[live.current.mode];
      sway += (pace.sway - sway) * Math.min(1, dt * 5);
      phase += dt * pace.speed;
      const moving = still.matches ? 0 : sway;
      spring(tail, 'at', live.current.side === 'right' ? 1 : -1, 120, 11, dt);
      spring(puff, 'at', moving * (1.6 + Math.sin(phase * 0.8) * 1.6), 150, 9, dt);
      shape.setAttribute('d', bubble(tail.at, puff.at));
      bars.forEach((bar, i) => {
        const s = state[i];
        const share = bars.length === 1 ? 0.5 : i / (bars.length - 1);
        const wave = Math.sin(phase + i * 0.9) * 0.6 + Math.sin(phase * 1.63 + i * 2.1) * 0.4;
        s.weight += ((i === live.current.active ? 1 : 0) - s.weight) * (still.matches ? 1 : Math.min(1, dt * 9));
        spring(s, 'length', 17 + s.weight * 9 + moving * (7 + wave * 15), 170, 10, dt);
        const half = Math.max(2, s.length);
        // At rest the bars trace a W, like the logo.
        const y = MIDDLE - Math.cos(share * Math.PI * 4) * (share > 0.3 && share < 0.7 ? 7 : 14) * (1 - moving * 0.6);
        bar.setAttribute('y1', (y - half).toFixed(2));
        bar.setAttribute('y2', (y + half).toFixed(2));
        bar.setAttribute('stroke-width', (5 + s.weight * 5).toFixed(2));
        bar.setAttribute('stroke-opacity', i < live.current.active ? 0.8 : (0.38 + s.weight * 0.62).toFixed(2));
      });
      if (visible) frame = requestAnimationFrame(tick);
    };
    const bounce = () => {
      state.forEach((s, i) => (s.push += 210 * (i % 2 ? 1 : -1)));
      puff.push += 90;
    };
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
  const gap = count === 1 ? 0 : Math.min(26, 140 / (count - 1));
  return (
    <svg ref={ref} className="voice" viewBox="0 0 220 200" fill="none" stroke="#fff" strokeLinecap="round" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d={bubble(side === 'right' ? 1 : -1, 0)} fill="#fff" fillOpacity="0.09" strokeWidth="2.5" strokeOpacity="0.8" strokeLinejoin="round" />
      {Array.from({ length: count }, (_, i) => {
        const x = 110 + (i - (count - 1) / 2) * gap;
        return <line key={i} x1={x} x2={x} y1={MIDDLE - 4} y2={MIDDLE + 4} strokeWidth="5" />;
      })}
    </svg>
  );
}
