// Where the sun stands on the screen, for the god rays (see glowPass.ts): into `out` (0..1 across and up, possibly
// beyond), returning how much of them to show - none with the sun behind the viewer, less the further off it is.
import * as THREE from "three";
import { sunDirection } from "./skySampling";

const forward = new THREE.Vector3(), way = new THREE.Vector3();

export function sunOnScreen(camera: THREE.Camera, azimuth: number, elevation: number, out: THREE.Vector2): number {
  way.set(...sunDirection(azimuth, elevation));
  camera.getWorldDirection(forward);
  const facing = forward.dot(way);
  if (facing <= 0.1) return 0;
  way.multiplyScalar(100).add(camera.getWorldPosition(forward)).project(camera);
  out.set((way.x + 1) / 2, (way.y + 1) / 2);
  const off = Math.hypot(Math.max(0, -out.x, out.x - 1), Math.max(0, -out.y, out.y - 1));
  return Math.max(0, 1 - off / 1.2) * Math.min(1, (facing - 0.1) / 0.3);
}

const point = new THREE.Vector3();
/** The same for a spot in the room (a scene's lamp the rays come from). */
export function pointOnScreen(camera: THREE.Camera, at: THREE.Vector3, out: THREE.Vector2): number {
  camera.getWorldDirection(forward);
  const facing = point.copy(at).sub(camera.getWorldPosition(way)).normalize().dot(forward);
  if (facing <= 0.1) return 0;
  point.copy(at).project(camera);
  out.set((point.x + 1) / 2, (point.y + 1) / 2);
  const off = Math.hypot(Math.max(0, -out.x, out.x - 1), Math.max(0, -out.y, out.y - 1));
  return Math.max(0, 1 - off / 0.6) * Math.min(1, (facing - 0.1) / 0.3);
}
