import type { Object3D, Vector3 } from "three";

export interface DoorAnimation {
  start: number;
  leaves: { panel: Object3D; from: Vector3; fromYaw: number; fromScale: number }[];
}
