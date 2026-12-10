import type { PerspectiveCamera, Scene } from "three";

// A view from outside the player: a mode's own camera (and whatever it draws,
// e.g. the player's figure). The pose still comes from freeTick - sight,
// doors and sound stay at the player - only the picture is taken elsewhere.
export interface ExternalView {
  // called every frame after the first-person camera is placed: puts the
  // camera where it belongs, and returns the heading the ears should have
  apply(camera: PerspectiveCamera, scene: Scene, dt: number, wallHeight: number): { fx: number; fz: number };
}