// Footsteps are heard from the camera, like on a film set: left or right as the
// figure stands in the picture, quieter the further it is. Every other sound
// stays with the figure's own ears.

import { MathUtils, Vector3, type PerspectiveCamera } from "three";

// as loud as recorded up to this many cells from the camera
const NEAR = 3.5;
// never quieter than this, however far
const FLOOR = 0.3;
// (never wholly in one ear)
const MAX_PAN = 0.8;

export function heardByCamera(camera: PerspectiveCamera, point: { x: number; y: number; z: number }) {
  const seen = new Vector3(point.x, point.y, point.z).applyMatrix4(camera.matrixWorldInverse);
  const halfWidth = Math.tan(MathUtils.degToRad(camera.fov) / 2) * camera.aspect * Math.max(-seen.z, 0.1);
  const distance = Math.hypot(point.x - camera.position.x, point.z - camera.position.z);
  return {
    pan: MathUtils.clamp(seen.x / halfWidth, -1, 1) * MAX_PAN,
    gain: MathUtils.clamp(NEAR / Math.max(distance, 0.01), FLOOR, 1),
  };
}
