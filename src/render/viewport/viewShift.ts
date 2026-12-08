// The 3D picture's sideways shift (the fantasy screen's compact panels, concept/fantasy-ui-implementation-plan.md
// 1.5): a panel slides over the view, which keeps its size, and the picture eases toward the part left free -
// a camera view offset, so picking and every pass see the same moved projection. In CSS pixels of the canvas.
import type { PerspectiveCamera } from "three";

let target = 0;
let current = 0;
// (what the camera was last given: redone only on a change)
let applied = { shift: 0, w: 0, h: 0 };

const SHIFT_TAU = 0.12; // seconds

export function setViewShift(px: number) {
  target = px;
}

// the next value easing from `cur` toward `goal` over `dt` seconds (snapping in the last half pixel)
export function stepShift(cur: number, goal: number, dt: number): number {
  const next = cur + (goal - cur) * (1 - Math.exp(-dt / SHIFT_TAU));
  return Math.abs(goal - next) < 0.5 ? goal : next;
}

// every frame: the camera's offset (w, h: the canvas size in CSS pixels)
export function applyViewShift(camera: PerspectiveCamera, w: number, h: number, dt: number) {
  current = stepShift(current, target, dt);
  if (current === applied.shift && w === applied.w && h === applied.h) return;
  applied = { shift: current, w, h };
  if (current === 0) camera.clearViewOffset();
  // (the picture moves right by `current`: the window onto it moves left)
  else camera.setViewOffset(w, h, -current, 0, w, h);
}
