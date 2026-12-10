// The fisheye lens: a barrel distortion of the 3D view, drawn
// by lensPass.ts. This file is the pure geometry both the picture and the pointer use, free of React and three.js.
//
// The camera renders a wider view (1 + k times the field of view's tangent), and a point of the screen at radius r
// (1 at the corners) shows the rendered picture at radius r (1 + k r²) / (1 + k). So the middle keeps its size,
// straight lines bow outwards, more is seen towards the edges, and the corners meet the corners: nothing is empty.
// All coordinates are normalized device coordinates (-1..1, y up).

import { MAP_RENDER_LIMITS } from "../game/renderLook";

// the setting's top, and k per unit of it
export const LENS_MAX_STRENGTH = MAP_RENDER_LIMITS.fisheye.max;
const LENS_K_PER_STRENGTH = 0.5;

const clampStrength = (value: number) => (Number.isFinite(value) ? Math.min(LENS_MAX_STRENGTH, Math.max(0, value)) : 0);

/** The distortion k for the setting (0..LENS_MAX_STRENGTH); 0: no lens. */
export function lensK(strength: number): number {
  return clampStrength(strength) * LENS_K_PER_STRENGTH;
}

type Point = { x: number; y: number };

// a point's squared radius, 1 at the screen's corners (round on the screen, whatever its aspect)
const radius2 = (p: Point, aspect: number) => (p.x * p.x * aspect * aspect + p.y * p.y) / (aspect * aspect + 1);

/** The camera's point (what a ray is cast through) shown at a point of the screen. Changes `p` and returns it. */
export function screenToCamera<P extends Point>(p: P, aspect: number, k: number): P {
  if (!k) return p;
  const s = (1 + k * radius2(p, aspect)) / (1 + k);
  p.x *= s;
  p.y *= s;
  return p;
}

/** Where on the screen a point of the camera's picture is shown (the inverse). Changes `p` and returns it. */
export function cameraToScreen<P extends Point>(p: P, aspect: number, k: number): P {
  if (!k) return p;
  const seen = Math.sqrt(radius2(p, aspect));
  if (!seen) {
    p.x *= 1 + k;
    p.y *= 1 + k;
    return p;
  }
  // Newton on k r³ + r = seen (1 + k), from above the root
  const goal = seen * (1 + k);
  let r = goal;
  for (let i = 0; i < 20; i++) {
    const step = (k * r * r * r + r - goal) / (3 * k * r * r + 1);
    r -= step;
    if (Math.abs(step) < 1e-9) break;
  }
  p.x *= r / seen;
  p.y *= r / seen;
  return p;
}

// ---- the camera's lens of the frame ----

interface LensCamera {
  userData: Record<string, unknown>;
  projectionMatrix: { elements: ArrayLike<number> };
}

/** The k the view is drawn with now (the frame loop sets it; 0: none). */
export const cameraLens = (camera: { userData: Record<string, unknown> }): number => (camera.userData.lens as number | undefined) ?? 0;

const aspectOf = (camera: LensCamera) => camera.projectionMatrix.elements[5] / camera.projectionMatrix.elements[0];

/** screenToCamera with the camera's lens of the frame. */
export function pickPoint<P extends Point>(camera: LensCamera, p: P): P {
  const k = cameraLens(camera);
  return k ? screenToCamera(p, aspectOf(camera), k) : p;
}

/** cameraToScreen with the camera's lens of the frame (for a projected point, drawn over the view). */
export function shownPoint<P extends Point>(camera: LensCamera, p: P): P {
  const k = cameraLens(camera);
  return k ? cameraToScreen(p, aspectOf(camera), k) : p;
}

// ---- the browser's own copy of the setting ----

const KEY = "voidcrew.fisheye";

export function loadFisheye(): number {
  try {
    return clampStrength(Number(localStorage.getItem(KEY) ?? 0));
  } catch {
    return 0; // (no storage: off)
  }
}

export function saveFisheye(strength: number) {
  try {
    localStorage.setItem(KEY, String(strength));
  } catch {
    // (it lasts as long as the page)
  }
}
