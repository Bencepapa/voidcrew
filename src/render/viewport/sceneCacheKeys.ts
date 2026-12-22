// Which cached files of the last scene a new build can't use. Pure. Every address in the texture table stands for fixed
// content (a store revision's folder, a draft's blob: URL; a local file edited on disk empties the whole cache instead),
// so only what left the table, or is filtered another way now, has to go.
import type { TextureSetFiles } from "../textureSets";

export type SceneUrlKeys = ReadonlyMap<string, string>;

export function sceneUrlKeys(sets: Readonly<Record<string, TextureSetFiles>>): SceneUrlKeys {
  const keys = new Map<string, string>();
  for (const set of Object.values(sets)) {
    for (const url of [set.diffuse, set.normal, set.depth, set.surface, set.emissive, set.glow]) {
      // (the shared flat maps belong to no set of their own)
      if (url && !url.includes("/textures/flat/")) keys.set(url, set.pixelArt ? "pixel" : "smooth");
    }
  }
  return keys;
}

export function staleSceneUrls(before: SceneUrlKeys, after: SceneUrlKeys): Set<string> {
  const stale = new Set<string>();
  for (const [url, key] of before) if (after.get(url) !== key) stale.add(url);
  return stale;
}

/** A cache key's file address, without the dev server's `?v=` (see `bust` in GameViewport). */
export const plainSceneUrl = (key: string) => key.replace(/\?v=\d+$/, "");
