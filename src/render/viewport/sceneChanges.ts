// What changed in the shared content since the scene was built, collected until the edits settle, and which of it the
// scene can take in place instead of being built again. Pure.

export interface SceneChanges {
  props: Set<string>;
  actors: Set<string>;
  items: Set<string>;
  textures: Set<string>;
}

const empty = (): SceneChanges => ({ props: new Set(), actors: new Set(), items: new Set(), textures: new Set() });

/** Collects changes. `take` gives them once and starts over; null when something came that needs the whole scene built. */
export function createSceneChanges() {
  let changes = empty();
  let whole = false;
  return {
    add(kind: keyof SceneChanges, ids: Iterable<string>) {
      for (const id of ids) changes[kind].add(id);
    },
    addWhole() { whole = true; },
    take(): SceneChanges | null {
      const taken = whole ? null : changes;
      changes = empty();
      whole = false;
      return taken;
    },
  };
}

/**
 * How a changed texture is taken over by the scene's walls, floors and ceilings: `none` wears it, only its pictures
 * changed (`maps`: put on the materials as they are), or what the geometry is made from did (`build`).
 * `shapes`: what each kit wearing it was made from, see kitShape; `now`: the same from the texture as it is now.
 */
export function deckTextureChange(shapes: readonly string[], now: string): "none" | "maps" | "build" {
  if (!shapes.length) return "none";
  return shapes.every(shape => shape === now) ? "maps" : "build";
}

type ShapeSet = { depth: string; pixelArt?: boolean; smooth?: boolean; grateLevels?: number; accent?: unknown;
  surface?: string; emissive?: string; glow?: string };

/** All of a texture that a kit's geometry and shaders depend on: not the pictures, nor the strengths read every frame. */
export function kitShape(set: ShapeSet, tuning: object | undefined): string {
  const { normal: _normal, rough: _rough, metal: _metal, footstepSound: _sound, ...build } = (tuning ?? {}) as Record<string, unknown>;
  return JSON.stringify([set.depth, !!set.pixelArt, !!set.smooth, set.grateLevels, set.accent, !!set.surface, !!set.emissive,
    !!set.glow, build]);
}
