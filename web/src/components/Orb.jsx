import { useEffect, useRef } from 'react';
import { PEOPLE } from '../lib/people.js';

// A sphere of dots that stands for whoever is speaking.
const MODES = {
  idle: { swell: 0.05, spin: 0.12, beat: 0 },
  speaking: { swell: 0.13, spin: 0.2, beat: 1 },
  listening: { swell: 0.03, spin: 0.08, beat: 0.35 },
  thinking: { swell: 0.08, spin: 1.1, beat: 0 },
};
const SHADES = 14;

function makePoints() {
  const points = [];
  const rows = 46;
  for (let row = 1; row < rows; row += 1) {
    const lat = (row / rows) * Math.PI;
    const around = Math.round(Math.sin(lat) * 84);
    for (let i = 0; i < around; i += 1) points.push([lat, (i / around) * Math.PI * 2]);
  }
  return points;
}
const POINTS = makePoints();

export function Orb({ speaker = 'guide', mode = 'idle', className = '' }) {
  const canvasRef = useRef(null);
  const want = useRef({});
  want.current = { rgb: PEOPLE[speaker].rgb, ...MODES[mode] };
  const redraw = useRef(() => {});

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const now = { ...want.current, rgb: [...want.current.rgb] };
    let size = 0;
    let ratio = 1;
    let turn = 0.6;
    let time = 0;
    let last = 0;
    let frame = 0;
    let visible = true;

    const draw = () => {
      if (!size) return;
      context.clearRect(0, 0, canvas.width, canvas.height);
      const radius = size * 0.37;
      const beat = now.beat * (0.5 + 0.5 * Math.sin(time * 7.3) * Math.sin(time * 3.1 + 1));
      const swell = now.swell * (1 + beat * 0.9);
      const shades = Array.from({ length: SHADES }, () => []);
      for (const [lat, lon] of POINTS) {
        const a = lon + turn;
        const wave =
          Math.sin(lat * 3 + time * 1.1 + Math.sin(lon * 2)) * 0.6 + Math.cos(lon * 3 - time * 0.8 + lat * 2) * 0.5 + Math.sin(lat * 7 - lon * 2 + time * 1.7) * 0.25;
        const r = radius * (1 + wave * swell);
        const ring = Math.sin(lat);
        const x = Math.cos(a) * ring;
        const z = Math.sin(a) * ring;
        const y = Math.cos(lat);
        // Lit from the upper left. The far side stays faintly visible, like glass.
        const light = Math.max(0, x * -0.45 + y * 0.6 + z * 0.66);
        const depth = (z + 1) / 2;
        const shade = Math.min(1, 0.07 + depth * 0.2 + light * light * 0.75 + Math.max(0, wave) * depth * 0.2);
        const dot = (0.55 + depth * 0.95) * ratio * (size / 460 + 0.28);
        shades[Math.min(SHADES - 1, Math.floor(shade * SHADES))].push(canvas.width / 2 + x * r * ratio, canvas.height / 2 - y * r * ratio, dot);
      }
      shades.forEach((dots, i) => {
        const level = (i + 1) / SHADES;
        const white = Math.max(0, level - 0.55) * 1.5;
        const [red, green, blue] = now.rgb.map((c) => Math.round(c + (255 - c) * white));
        context.fillStyle = `rgba(${red},${green},${blue},${level})`;
        context.beginPath();
        for (let d = 0; d < dots.length; d += 3) {
          context.moveTo(dots[d] + dots[d + 2], dots[d + 1]);
          context.arc(dots[d], dots[d + 1], dots[d + 2], 0, 6.283);
        }
        context.fill();
      });
    };

    const tick = (at) => {
      const dt = Math.min(0.05, (at - last) / 1000 || 0);
      last = at;
      const ease = 1 - Math.exp(-dt * 4);
      for (const key of ['swell', 'spin', 'beat']) now[key] += (want.current[key] - now[key]) * ease;
      now.rgb = now.rgb.map((c, i) => c + (want.current.rgb[i] - c) * ease);
      time += dt;
      turn += dt * now.spin;
      draw();
      frame = requestAnimationFrame(tick);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (still.matches) {
        Object.assign(now, want.current, { beat: 0 });
        draw();
      } else if (visible) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };
    redraw.current = () => {
      if (still.matches) run();
    };

    const resize = new ResizeObserver(([entry]) => {
      size = entry.contentRect.width;
      ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = canvas.height = Math.round(size * ratio);
      draw();
    });
    const watch = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      run();
    });
    resize.observe(canvas);
    watch.observe(canvas);
    still.addEventListener('change', run);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      watch.disconnect();
      still.removeEventListener('change', run);
    };
  }, []);

  useEffect(() => {
    redraw.current();
  }, [speaker, mode]);
  return <canvas ref={canvasRef} className={`orb ${className}`} aria-hidden="true" />;
}
