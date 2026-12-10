// The on-screen FPS counter's switch (this session only).
let show = false;
const listeners = new Set<() => void>();
export const fpsCounterEnabled = () => show;
export function setFpsCounter(enabled: boolean) {
  show = enabled;
  for (const listener of listeners) listener();
}
export function subscribeFpsCounter(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
