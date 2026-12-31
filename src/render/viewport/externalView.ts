import type { SmokeEmitter } from "../smoke";
import type { MeshStandardMaterial, PerspectiveCamera, Scene, Texture, Vector2 } from "three";

// makes a sprite's material take the map's baked light, as the NPCs' do
export type LightSprite = (material: MeshStandardMaterial, normalStrength: number, normalMap: Texture) => void;

// something a view's click or Use can work, however far: walk to `point`, then
// open the `door` or `run` it
export interface PickedTarget {
  point: { x: number; z: number };
  door?: { x: number; y: number };
  run?: () => void;
}

// smoke of the view's own, lit by the map's lamps and stopped by its walls. The emitters may be moved, paused and
// let go again at any time; returns what takes it away
export type ViewSmoke = (emitters: SmokeEmitter[]) => () => void;

export interface ViewPicking {
  // what is drawn at this screen point (messages and loose items are the view's own)
  at(ndc: Vector2): PickedTarget | null;
  // a friendly NPC within reach of this spot
  talkNear(x: number, z: number): PickedTarget | null;
}

// A view from outside the player: a mode's own camera (and whatever it draws,
// e.g. the player's figure). The pose still comes from freeTick - sight,
// doors and sound stay at the player - only the picture is taken elsewhere.
export interface ExternalView {
  // only draws into the player's or editor's view: the camera and the sight stay as they are
  keepsCamera?: boolean;
  // a scene has been built: add what this view draws to it
  attach(scene: Scene, light: LightSprite, picking: ViewPicking, smoke: ViewSmoke): () => void;
  // the figures all stand square to the view, as if it were endlessly far off, instead of each turning toward the camera:
  // for a camera high above, near which a turned figure looks askew
  square?: () => boolean;
  // called every frame after the first-person camera is placed: puts the
  // camera where it belongs, and returns the heading the ears should have
  apply(camera: PerspectiveCamera, dt: number, wallHeight: number): { fx: number; fz: number };
}
