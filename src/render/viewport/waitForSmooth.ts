// Calls `done` once the game would run smoothly if shown: nothing is loading
// or rebuilding and the recent frames came at 30 FPS or better - or after
// `maxMs`, so a slow machine still gets in. Returns the way to give up.

import { loadBusy } from "../../loadStatus";

const FRAMES = 20;
const SMOOTH_MS = 34;

export function waitForSmooth(done: () => void, maxMs = 30_000) {
  const began = performance.now();
  let last = began;
  const frames: number[] = [];
  let request = requestAnimationFrame(function step() {
    const now = performance.now();
    if (loadBusy()) frames.length = 0;
    else frames.push(now - last);
    last = now;
    if (frames.length > FRAMES) frames.shift();
    const median = [...frames].sort((a, b) => a - b)[FRAMES >> 1];
    if ((frames.length === FRAMES && median <= SMOOTH_MS) || now - began >= maxMs) done();
    else request = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(request);
}
