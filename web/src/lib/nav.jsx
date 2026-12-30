import { useMotionValueEvent, useScroll } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';

/** True while someone reads down the page. Scrolling back up, or reaching the top, makes it false again. */
export function useReadingDown() {
  const { scrollY } = useScroll();
  const [down, setDown] = useState(false);
  const turned = useRef(0); // where the current direction began, so tiny wobbles are ignored
  useMotionValueEvent(scrollY, 'change', (y) => {
    if (y < 60) {
      turned.current = y;
      return setDown(false);
    }
    if (down ? y > turned.current : y < turned.current) turned.current = y;
    if (Math.abs(y - turned.current) > 24) {
      turned.current = y;
      setDown(!down);
    }
    return undefined;
  });
  return down;
}

/**
 * A drop of clear glass that flows to whichever `[data-drop]` link is pointed at or focused.
 * Its two edges ride separate springs, so it stretches as it moves. Put `ref` on the bar and `drop` inside it.
 */
export function useGlassDrop() {
  const bar = useRef(null);
  const drop = useRef(null);
  const run = useRef(0);
  const live = useRef({ left: 0, right: 0, leftPush: 0, rightPush: 0, show: 0, showPush: 0, target: null, last: 0 }).current;

  const wake = useCallback(() => {
    cancelAnimationFrame(run.current);
    live.last = performance.now();
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = (now) => {
      const dt = Math.min(0.025, (now - live.last) / 1000);
      live.last = now;
      const move = (key, goal, stiffness, damping) => {
        if (still) live[key] = goal;
        else {
          live[`${key}Push`] += ((goal - live[key]) * stiffness - live[`${key}Push`] * damping) * dt;
          live[key] += live[`${key}Push`] * dt;
        }
        return Math.abs(goal - live[key]) + Math.abs(live[`${key}Push`]) * 0.02;
      };
      let rest = move('show', live.target ? 1 : 0, 300, live.target ? 17 : 32);
      if (live.target) {
        const left = live.target.offsetLeft;
        const right = left + live.target.offsetWidth;
        const goingRight = left + right > live.left + live.right;
        rest += move('left', left, goingRight ? 190 : 420, goingRight ? 19 : 25);
        rest += move('right', right, goingRight ? 420 : 190, goingRight ? 25 : 19);
      }
      const node = drop.current;
      if (!node) return;
      const width = Math.max(20, live.right - live.left);
      const natural = live.target?.offsetWidth ?? width;
      const squeeze = Math.max(0.82, Math.min(1.06, 1 - (width - natural) / 900)); // longer means thinner
      const shown = Math.max(0, live.show);
      node.style.width = `${width}px`;
      node.style.opacity = Math.min(1, shown);
      node.style.transform = `translate(${live.left}px, -50%) scale(${0.7 + shown * 0.3}, ${(0.5 + shown * 0.5) * squeeze})`;
      if (rest > 0.02) run.current = requestAnimationFrame(tick);
    };
    run.current = requestAnimationFrame(tick);
  }, [live]);

  useEffect(() => {
    const node = bar.current;
    const aim = (event) => {
      const link = event.target.closest?.('[data-drop]');
      if (!link || link === live.target) return;
      if (event.type === 'focusin' && !link.matches(':focus-visible')) return;
      if (event.pointerType === 'touch') return;
      if (live.show < 0.1) Object.assign(live, { left: link.offsetLeft, right: link.offsetLeft + link.offsetWidth, leftPush: 0, rightPush: 0 });
      live.target = link;
      wake();
    };
    const release = (event) => {
      if (event.type === 'pointerout' && event.relatedTarget?.closest?.('[data-drop]')) return;
      live.target = null;
      wake();
    };
    const events = { pointerover: aim, focusin: aim, pointerout: release, focusout: release };
    for (const [name, act] of Object.entries(events)) node.addEventListener(name, act);
    const resize = new ResizeObserver(() => live.target && wake()); // the bar changes width under the pointer
    resize.observe(node);
    return () => {
      cancelAnimationFrame(run.current);
      resize.disconnect();
      for (const [name, act] of Object.entries(events)) node.removeEventListener(name, act);
    };
  }, [live, wake]);

  return { ref: bar, drop: <span ref={drop} className="nav-drop" aria-hidden="true" /> };
}
