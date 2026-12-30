import { useInView } from 'motion/react';
import { useEffect, useRef } from 'react';

// Which scene sits behind the glass, and whether that person is speaking. Speaking thins the fog.
export const scene = { name: 'caller', speaking: false };
const watchers = new Set();

export function showScene(name, speaking = false) {
  if (scene.name === name && scene.speaking === speaking) return;
  Object.assign(scene, { name, speaking });
  watchers.forEach((watcher) => watcher());
}
export function watchScene(watcher) {
  watchers.add(watcher);
  return () => watchers.delete(watcher);
}

export function useScene(name, speaking = false) {
  useEffect(() => showScene(name, speaking), [name, speaking]);
}

/** Shows a scene while the returned ref's section fills the middle of the screen. */
export function useSectionScene(name, speaking = false) {
  const ref = useRef(null);
  const here = useInView(ref, { margin: '-49% 0px -49% 0px' });
  useEffect(() => {
    if (here) showScene(name, speaking);
  }, [here, name, speaking]);
  return ref;
}
