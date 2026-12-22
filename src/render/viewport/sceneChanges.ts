// What changed in the shared content since the scene was built, collected until the edits settle, and which of it the
// scene can take in place instead of being built again. Pure.

import type { RefreshCause } from "./refreshLog";

export interface SceneChanges {
  props: Set<string>;
  doors: Set<string>;
  actors: Set<string>;
  items: Set<string>;
  textures: Set<string>;
}

const empty = (): SceneChanges => ({ props: new Set(), doors: new Set(), actors: new Set(), items: new Set(), textures: new Set() });

/** Collects changes. `take` gives them once and starts over; `whole`: what came that needs the whole scene built. */
export function createSceneChanges() {
  let changes = empty();
  let whole: RefreshCause[] = [];
  return {
    add(kind: keyof SceneChanges, ids: Iterable<string>) {
      for (const id of ids) changes[kind].add(id);
    },
    addWhole(cause: RefreshCause) { whole.push(cause); },
    take() {
      const taken = { changes, whole };
      changes = empty();
      whole = [];
      return taken;
    },
  };
}

/** What a kit was made from: its depth map's address, and all else its geometry and shaders depend on. */
export interface KitShape { depth: string; rest: string }

/**
 * How a changed texture is taken over by the scene's walls, floors and ceilings: `none` wears it, only its pictures
 * changed (`maps`: put on the materials as they are), its depth map has another address (`depth`: as good as `maps` if
 * the picture there is the same one, as after a publish), or what the geometry is made from did (`build`).
 * `shapes`: what each kit wearing it was made from; `now`: the same from the texture as it is now.
 */
export function deckTextureChange(shapes: readonly KitShape[], now: KitShape): "none" | "maps" | "depth" | "build" {
  if (!shapes.length) return "none";
  if (shapes.some(shape => shape.rest !== now.rest)) return "build";
  return shapes.every(shape => shape.depth === now.depth) ? "maps" : "depth";
}

type ShapeSet = { depth: string; pixelArt?: boolean; smooth?: boolean; grateLevels?: number; accent?: unknown;
  surface?: string; emissive?: string; glow?: string };

/** Not in it: the pictures, and the strengths read every frame. */
export function kitShape(set: ShapeSet, tuning: object | undefined): KitShape {
  const { normal: _normal, rough: _rough, metal: _metal, footstepSound: _sound, ...build } = (tuning ?? {}) as Record<string, unknown>;
  return {
    depth: set.depth,
    rest: JSON.stringify([!!set.pixelArt, !!set.smooth, set.grateLevels, set.accent, !!set.surface, !!set.emissive, !!set.glow, build]),
  };
}

type Grid = { width: number; height: number; data: Float32Array; solid?: Uint8Array };
const sameCells = (a: ArrayLike<number> | undefined, b: ArrayLike<number> | undefined) => {
  if (!a || !b) return a === b;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};
/** Whether two depth maps give the same relief, whatever files they came from. */
export const sameHeights = (a: Grid, b: Grid) =>
  a.width === b.width && a.height === b.height && sameCells(a.data, b.data) && sameCells(a.solid, b.solid);
