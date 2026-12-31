import { useEffect, useRef } from 'react';
import { scene, watchScene } from '../lib/scene.js';
import caller from '../scenes/caller.webp';
import desk from '../scenes/desk.webp';
import employer from '../scenes/employer.webp';
import manager from '../scenes/manager.webp';
import referee from '../scenes/referee.webp';

// The foggy window behind every page. The fog thins where the pointer wipes it, and when someone speaks.
// `focus` is where the subject sits, so narrow screens crop around it.
const SCENES = {
  caller: { src: caller, focus: 0.64, fog: [0.5, 0.59, 0.6] },
  referee: { src: referee, focus: 0.64, fog: [0.38, 0.47, 0.48] },
  employer: { src: employer, focus: 0.65, fog: [0.62, 0.52, 0.45] },
  manager: { src: manager, focus: 0.65, fog: [0.62, 0.52, 0.45] },
  desk: { src: desk, focus: 0.56, fog: [0.52, 0.55, 0.53] },
};
const TRAIL = 14;
const MAX_WIDTH = 720; // the picture is soft, so a small canvas looks the same and costs little
const FRAME_MS = 1000 / 30;

const VERTEX = `#version 300 es
void main() { vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2. - 1., 0, 1); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D from, to;
uniform vec2 size, lean;
uniform vec2 focus;
uniform vec3 fogFrom, fogTo, trail[${TRAIL}];
uniform float blend, time, clarity;
out vec4 color;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float drift(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 5.) * .3 + noise(p * 4.3 + 9.) * .15; }

vec2 cover(vec2 uv, float focusX) {
  float screen = size.x / size.y, picture = 1.6;
  vec2 span = screen > picture ? vec2(1., picture / screen) : vec2(screen / picture, 1.);
  span *= .94;
  float left = clamp(focusX - span.x * .5, .02, .98 - span.x);
  if (screen > picture * .8) left = (1. - span.x) * .5;
  float top = (1. - span.y) * .3;
  return vec2(left, top) + uv * span + lean * .012;
}
vec3 soft(sampler2D picture, vec2 at, float radius) {
  vec3 sum = vec3(0);
  float level = log2(max(radius * 420., 1.));
  for (int i = 0; i < 14; i++) {
    float t = float(i) + .5, a = t * 2.39996;
    sum += textureLod(picture, at + vec2(cos(a), sin(a) * 1.6) * sqrt(t / 14.) * radius, level).rgb;
  }
  return sum / 14.;
}
void main() {
  vec2 uv = vec2(gl_FragCoord.x / size.x, 1. - gl_FragCoord.y / size.y);
  float ratio = size.x / size.y;
  float mist = drift(uv * vec2(ratio, 1.) * 1.7 + vec2(time * .035, sin(time * .05) * .3));
  float wiped = 0.;
  for (int i = 0; i < ${TRAIL}; i++) {
    float far = length((uv - trail[i].xy) * vec2(ratio, 1.) * (1. + .25 * (mist - .5)));
    wiped = max(wiped, smoothstep(.24, .03, far) * trail[i].z);
  }
  float change = sin(blend * 3.14159);
  float fog = clamp(.5 + mist * .5 - clarity * .46 - wiped * .75 + change * .5, 0., 1.);
  float radius = mix(.0015, .034, fog);
  vec3 picture = soft(to, cover(uv, focus.y), radius);
  if (blend < 1.) picture = mix(soft(from, cover(uv, focus.x), radius), picture, smoothstep(.2, .8, blend));
  picture = mix(picture, mix(fogFrom, fogTo, blend), fog * .42);
  picture = max(mix(vec3(dot(picture, vec3(.3, .59, .11))), picture, 1.4), 0.) * (.96 - .12 * smoothstep(.4, 1., uv.y));
  float bright = dot(picture, vec3(.3, .59, .11));
  picture *= 1. - .3 * smoothstep(.42, .8, bright); // white text has to stay readable over windows and lamps
  color = vec4(picture + (hash(gl_FragCoord.xy) - .5) * .008, 1);
}`;

export function Backdrop() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) return undefined; // the plain picture underneath stays
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return undefined;
    gl.useProgram(program);
    const spot = (name) => gl.getUniformLocation(program, name);
    const at = Object.fromEntries(['size', 'lean', 'focus', 'fogFrom', 'fogTo', 'trail', 'blend', 'time', 'clarity', 'from', 'to'].map((name) => [name, spot(name)]));
    gl.uniform1i(at.from, 0);
    gl.uniform1i(at.to, 1);

    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const textures = new Map();
    let gone = false;
    const load = (name) => {
      if (!textures.has(name)) {
        const image = new Image();
        image.src = SCENES[name].src;
        textures.set(name, image.decode().then(() => {
          if (gone) return null;
          const texture = gl.createTexture();
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, image);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          return texture;
        }));
      }
      return textures.get(name);
    };

    let from = null;
    let to = null;
    let blend = 1;
    let clarity = 0;
    let time = 20;
    let last = 0;
    let frame = 0;
    const lean = [0, 0];
    const pointer = [0, 0];
    const trail = Array.from({ length: TRAIL }, () => [0, 0, 0]);
    let next = 0;

    const draw = () => {
      if (!to) return;
      const [a, b] = [SCENES[from.name], SCENES[to.name]];
      [from, to].forEach(({ texture }, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
      });
      gl.uniform2f(at.size, canvas.width, canvas.height);
      gl.uniform2f(at.lean, ...lean);
      gl.uniform2f(at.focus, a.focus, b.focus);
      gl.uniform3f(at.fogFrom, ...a.fog);
      gl.uniform3f(at.fogTo, ...b.fog);
      gl.uniform3fv(at.trail, trail.flat());
      gl.uniform1f(at.blend, blend);
      gl.uniform1f(at.time, time);
      gl.uniform1f(at.clarity, clarity);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const tick = (now) => {
      frame = requestAnimationFrame(tick);
      if (now - last < FRAME_MS - 4) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      time += dt;
      blend = Math.min(1, blend + dt / 1.3);
      clarity += ((scene.speaking ? 1 : 0) - clarity) * Math.min(1, dt * 2.5);
      for (let i = 0; i < 2; i += 1) lean[i] += (pointer[i] - lean[i]) * Math.min(1, dt * 3);
      for (const point of trail) point[2] = Math.max(0, point[2] - dt * 0.42); // the fog comes back
      draw();
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (still.matches) {
        blend = 1;
        clarity = scene.speaking ? 1 : 0;
        draw();
      } else frame = requestAnimationFrame(tick);
    };

    const change = async () => {
      const { name } = scene;
      if (to?.name === name) return still.matches && run();
      const texture = await load(name).catch(() => null);
      if (!texture || gone || scene.name !== name || to?.name === name) return undefined;
      from = to ?? { name, texture };
      blend = to ? 0 : 1;
      to = { name, texture };
      canvas.classList.add('is-ready');
      if (still.matches) run();
      return undefined;
    };
    const wipe = (event) => {
      if (still.matches) return;
      const x = event.clientX / window.innerWidth;
      const y = event.clientY / window.innerHeight;
      pointer[0] = x - 0.5;
      pointer[1] = y - 0.5;
      const latest = trail[(next + TRAIL - 1) % TRAIL];
      if (latest[2] > 0.9 && Math.hypot(latest[0] - x, latest[1] - y) < 0.035) return;
      trail[next] = [x, y, 1];
      next = (next + 1) % TRAIL;
    };
    const resize = () => {
      const scale = Math.min(1, MAX_WIDTH / Math.max(window.innerWidth, window.innerHeight * 0.7));
      canvas.width = Math.round(window.innerWidth * scale);
      canvas.height = Math.round(window.innerHeight * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
      draw();
    };

    resize();
    change();
    run();
    const others = setTimeout(() => Object.keys(SCENES).forEach((name) => load(name).catch(() => {})), 1_500);
    const unwatch = watchScene(change);
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', wipe, { passive: true });
    still.addEventListener('change', run);
    return () => {
      gone = true;
      clearTimeout(others);
      cancelAnimationFrame(frame);
      unwatch();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', wipe);
      still.removeEventListener('change', run);
    };
  }, []);

  // Light on the glass follows the pointer. One listener serves every panel.
  useEffect(() => {
    const shine = (event) => {
      const glass = event.target.closest?.('.glass');
      if (!glass) return;
      const box = glass.getBoundingClientRect();
      glass.style.setProperty('--x', `${event.clientX - box.left}px`);
      glass.style.setProperty('--y', `${event.clientY - box.top}px`);
    };
    window.addEventListener('pointermove', shine, { passive: true });
    return () => window.removeEventListener('pointermove', shine);
  }, []);

  return (
    <div className="backdrop" aria-hidden="true">
      <canvas ref={ref} />
      <i />
    </div>
  );
}
