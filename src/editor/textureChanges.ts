// What changed between two states of the texture table, as the game's scene sees it. Pure: the scene is built from the
// table once, so a change of a texture's files or relief needs a new build, while its normal strength, roughness and
// metalness are read every frame (see frameLoop.ts) and need none on walls, floors and ceilings.

import type { TextureSetPaths } from "../render/textureSets";
import type { TextureTuning } from "../render/textureTuning";

export type SceneTextureKeys = Map<string, { build: string; look: string }>;

export function sceneTextureKeys(sets: Readonly<Record<string, TextureSetPaths>>, included: (id: string) => boolean,
  tuningOf: (id: string) => TextureTuning | undefined): SceneTextureKeys {
  const keys: SceneTextureKeys = new Map();
  for (const [id, set] of Object.entries(sets)) {
    if (!included(id)) continue;
    // (a footstep sound is no part of the picture at all)
    const { normal, rough, metal, footstepSound: _sound, ...build } = tuningOf(id) ?? {};
    keys.set(id, {
      build: JSON.stringify([set.diffuse, set.normal, set.depth, set.surface, set.emissive, set.glow, set.pixelArt, !!set.smooth,
        set.grateLevels, set.accent, build]),
      look: JSON.stringify([normal, rough, metal]),
    });
  }
  return keys;
}

/** `build`: added, removed, or other files or relief; `look`: only the values the scene reads live. */
export function textureChanges(before: SceneTextureKeys, after: SceneTextureKeys) {
  const build: string[] = [], look: string[] = [];
  for (const [id, key] of after) {
    const old = before.get(id);
    if (!old || old.build !== key.build) build.push(id);
    else if (old.look !== key.look) look.push(id);
  }
  for (const id of before.keys()) if (!after.has(id)) build.push(id);
  return { build, look };
}
