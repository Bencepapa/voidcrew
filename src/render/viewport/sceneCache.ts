import { type Interaction } from "../../game/interactions";
import * as THREE from "three";
import type { LightBakeResult } from "../lightBake.worker";
import { createReliefWallGeometry, loadHeightGrid } from "../reliefMesh";
import { fetchDecalManifest } from "../decals";
import { createBakeCache } from "../lightBakeCache";
import type { TextureSetFiles } from "../textureSets";
import { plainSceneUrl, sceneUrlKeys, staleSceneUrls, type SceneUrlKeys } from "./sceneCacheKeys";

// the baked light grids of the last few scenes (see render/lightBakeCache.ts): a rebuild whose light inputs did not change
// (a wall texture, say) reuses its grid instead of baking again
export const bakeCache = createBakeCache<Omit<LightBakeResult, "timing">>(4);

// What one build of the scene leaves for the next - an edit rebuilds the
// deck, but its walls' textures and relief don't change: the renderer (and
// the shaders it has compiled), the wall kits' textures, the depth maps and
// the relief geometry (with its AO map and raycast hierarchy), each keyed
// by everything it's made from. Emptied when the textures hot-reload
// (`version`) and when the view goes; what a changed texture leaves behind
// goes at the next build (see syncSceneCache).
export interface SceneCache {
  renderer: THREE.WebGLRenderer | null;
  // whether the renderer was asked for antialiasing (fixed when it's made:
  // a change of the setting makes a new one)
  antialias: boolean;
  version: string;
  // the texture table the last build was made from, and which refresh it was
  urls?: SceneUrlKeys;
  refresh?: number;
  textures: Map<string, THREE.Texture>;
  decalTextures: Map<string, Promise<THREE.Texture>>;
  decalManifest: ReturnType<typeof fetchDecalManifest> | null;
  decalGeometries: Map<string, THREE.BufferGeometry | null>;
  grids: Map<string, ReturnType<typeof loadHeightGrid>>;
  reliefs: Map<string, Promise<ReturnType<typeof createReliefWallGeometry> | null>>;
}
export function clearSceneCache(cache: SceneCache) {
  for (const tex of cache.textures.values()) tex.dispose();
  cache.textures.clear();
  for (const tex of cache.decalTextures.values()) tex.then((t) => t.dispose()).catch(() => {});
  cache.decalTextures.clear();
  cache.decalManifest = null;
  for (const geo of cache.decalGeometries.values()) geo?.dispose();
  cache.decalGeometries.clear();
  cache.grids.clear();
  for (const relief of cache.reliefs.values()) disposeRelief(relief);
  cache.reliefs.clear();
}

/** Another map comes: the pictures of the one left go out of the graphics memory (a phone has no room for both; what cannot
 *  be put there is drawn black). They stay loaded, and whatever the new map wears is put back as it is drawn. */
export function releaseSceneTextures(cache: Pick<SceneCache, "textures" | "decalTextures">) {
  for (const tex of cache.textures.values()) tex.dispose();
  for (const tex of cache.decalTextures.values()) tex.then(loaded => loaded.dispose()).catch(() => {});
}

function disposeRelief(relief: Promise<ReturnType<typeof createReliefWallGeometry> | null>) {
  relief.then((r) => {
    r?.geometry.dispose();
    r?.aoMap.dispose();
  }).catch(() => {});
}

type Grid = ReturnType<typeof loadHeightGrid>;
const failedGrids = new WeakSet<Grid>();
/** A depth map read once for every surface wearing it. One that would not load stays so until the next refresh. */
export function cachedGrid(cache: Pick<SceneCache, "grids">, url: string, load: () => Grid): Grid {
  let grid = cache.grids.get(url);
  if (!grid) {
    const made = grid = load();
    cache.grids.set(url, made);
    made.catch(() => { failedGrids.add(made); });
  }
  return grid;
}

/**
 * Readies the cache for a build: all of it goes when local files changed on disk (`version`), otherwise only the files of
 * textures that changed since the last build. A `refresh` (shared content came in) also retries what had not loaded.
 */
export function syncSceneCache(cache: SceneCache, version: string, refresh: number, sets: Readonly<Record<string, TextureSetFiles>>) {
  const urls = sceneUrlKeys(sets);
  if (cache.version !== version) clearSceneCache(cache);
  else {
    const stale = staleSceneUrls(cache.urls ?? new Map(), urls);
    const retry = cache.refresh !== refresh;
    if (retry) cache.decalManifest = null;
    // (a draft's picture that is in no texture set: a decal's, a pickup's, an NPC's; one still in use loads again at once)
    const draftFile = (key: string) => retry && key.startsWith("blob:") && !urls.has(key);
    for (const [key, tex] of cache.decalTextures) {
      if (!draftFile(key)) continue;
      tex.then(loaded => loaded.dispose()).catch(() => {});
      cache.decalTextures.delete(key);
    }
    for (const [key, tex] of cache.textures) {
      if (!stale.has(plainSceneUrl(key)) && !(retry && !tex.image) && !draftFile(key)) continue;
      tex.dispose();
      cache.textures.delete(key);
    }
    if (stale.size) for (const key of cache.grids.keys()) if (stale.has(plainSceneUrl(key))) cache.grids.delete(key);
    if (retry) for (const [key, grid] of cache.grids) if (failedGrids.has(grid)) cache.grids.delete(key);
    let geometryGone = false;
    if (stale.size) for (const [key, relief] of cache.reliefs) {
      // (a relief's key starts with its depth map's address: see reliefGeometry.ts)
      if (!stale.has(plainSceneUrl(key.slice(0, key.indexOf("|"))))) continue;
      disposeRelief(relief);
      cache.reliefs.delete(key);
      geometryGone = true;
    }
    // (cut from the relief they lie on)
    if (geometryGone) {
      for (const geo of cache.decalGeometries.values()) geo?.dispose();
      cache.decalGeometries.clear();
    }
  }
  cache.version = version;
  cache.refresh = refresh;
  cache.urls = urls;
}

/** The scene took over changed textures in place: what it wore before goes at the next build too, with what it wears now. */
export function noteSceneFiles(cache: SceneCache, sets: Readonly<Record<string, TextureSetFiles>>) {
  cache.urls = new Map([...cache.urls ?? [], ...sceneUrlKeys(sets)]);
}

/** A depth map moved to another address with the same heights: the reliefs built from it go on under the new one. */
export function moveReliefs(cache: Pick<SceneCache, "reliefs">, from: string, to: string) {
  if (from === to) return;
  for (const [key, relief] of [...cache.reliefs]) {
    if (!key.startsWith(from + "|")) continue;
    cache.reliefs.delete(key);
    const moved = to + key.slice(from.length);
    if (cache.reliefs.has(moved)) continue;
    cache.reliefs.set(moved, relief);
  }
}

export function renderedSpecs<T extends { interaction?: Interaction }>(specs: readonly T[] | undefined): string | undefined {
  return JSON.stringify(specs?.map(({ interaction: _interaction, ...spec }) => spec));
}
