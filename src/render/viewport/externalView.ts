import type { MeshStandardMaterial, PerspectiveCamera, Scene, Texture } from "three";

// makes a sprite's material take the map's baked light, as the NPCs' do
export type LightSprite = (material: MeshStandardMaterial, normalStrength: number, normalMap: Texture) => void;

// A view from outside the player: a mode's own camera (and whatever it draws,
// e.g. the player's figure). The pose still comes from freeTick - sight,
// doors and sound stay at the player - only the picture is taken elsewhere.
export interface ExternalView {
  // a scene has been built: add what this view draws to it
  attach(scene: Scene, light: LightSprite): () => void;
  // called every frame after the first-person camera is placed: puts the
  // camera where it belongs, and returns the heading the ears should have
  apply(camera: PerspectiveCamera, dt: number, wallHeight: number): { fx: number; fz: number };
}
