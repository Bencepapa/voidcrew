// The guest's way to the shared store: no listing, no polling, no loading of the whole store. The map on screen says
// which shared ids it references (game/mapSharedRefs.ts). Missing assets and newer revisions of bundled textures
// are fetched by their own folders. A prop's or door
// type's own textures are known once its definition is in, so the lookup repeats until nothing new is missing.
//
// World story sources have a separate, once-per-world listing because they need no map references.
// Not covered (they stay as the bundled files give them, see the report of the egress work): shared dialogue
// libraries and shops (`npm run pull:shared` bundles them into src/), other maps' loading pictures, anything an
// id in a story text names.

import { ACTOR_TYPES } from "../game/actors";
import { actorAttachmentAssetRefs } from "../game/actorAttachmentFields";
import { sharedSample } from "../audio/sharedSamples";
import { isSharedDefinitionId, isSharedImageId, isSharedTextureId, mapSharedRefs, worldOfAssetId } from "../game/mapSharedRefs";
import { doorSoundIds } from "../game/doorSounds";
import { floorOperableTexture, PROP_TYPES, switchSpriteImagesOf } from "../game/props";
import type { GameMap } from "../game/types";
import type { WorldId } from "../game/worlds";
import { propAppearanceTextureIds } from "../game/builtinPropAppearance";
import { bundledDefinitions, bundledImages, bundledSounds, bundledTextures } from "../game/sharedBuiltins";
import { sharedImage } from "../render/sharedImages";
import { textureTuning } from "../render/textureTuning";
import { retextured } from "../render/viewport/propRetexture";
import { isTextureSetId } from "../render/textureSets";
import { sharedConfigured } from "./sharedAuth";
import { loadSharedActorsById } from "./sharedActors";
import { doorType, loadSharedDoorsById } from "./sharedDoorTypes";
import { loadSharedImagesById } from "./sharedImages";
import { loadSharedPropsById } from "./sharedProps";
import { loadSharedTexturesById } from "./sharedTextures";
import { sharedInfo } from "./textureLibrary";
import { loadSharedSounds } from "./sharedSounds";
import { loadOnce } from "./loadGate";
import { beginLoadTask } from "../loadStatus";
import { loadSharedStories } from "./sharedCommon";
import { loadSharedLightSettings } from "./lightSourceSettings";
import { creatureSpawnActorRefs } from "./mapStore";

const MAX_ROUNDS = 3;
// ids asked for in this page load, found or not: a missing one is not asked again
const asked = new Set<string>();

const byWorld = (ids: Iterable<string>) => {
  const groups = new Map<WorldId, Set<string>>();
  for (const id of ids) {
    const world = worldOfAssetId(id);
    if (!groups.has(world)) groups.set(world, new Set());
    groups.get(world)!.add(id);
  }
  return groups;
};

function propTextureIds(id: string, override?: string) {
  const prop = PROP_TYPES[id];
  if (!prop || prop.kind === "fence" && override) return [];
  return propAppearanceTextureIds(retextured(prop, override, isTextureSetId));
}

function addActorAttachmentAssets(map: GameMap, textures: Set<string>, images: Set<string>) {
  const ids = new Set([...(map.actors ?? []), ...(map.creatures ?? [])].map(spec => spec.actor));
  for (const id of creatureSpawnActorRefs(map.id)) ids.add(id);
  for (const id of ids) {
    for (const ref of actorAttachmentAssetRefs(ACTOR_TYPES[id]?.attachments)) {
      if (ref.kind === "texture" && isSharedTextureId(ref.id)) textures.add(ref.id);
      if (ref.kind === "item" && isSharedImageId(ref.id)) images.add(ref.id);
    }
  }
}

// Full-store loading still needs references introduced by the built-in index.
export async function loadBuiltinPropTexturesForMap(map: GameMap) {
  const ids = new Set((map.props ?? []).flatMap(spec => isSharedDefinitionId(spec.prop) ? [] : propTextureIds(spec.prop, spec.texture)));
  const images = new Set<string>();
  for (const spec of map.props ?? []) {
    for (const id of switchSpriteImagesOf(spec)) if (isSharedImageId(id)) images.add(id);
    const tile = floorOperableTexture(spec);
    if (tile && isSharedTextureId(tile)) ids.add(tile);
    if (tile && isSharedImageId(tile) && !sharedImage(tile) && !asked.has(tile)) images.add(tile);
  }
  addActorAttachmentAssets(map, ids, images);
  const missing = [...ids].filter(id => isSharedTextureId(id) && !isTextureSetId(id) && !asked.has(id));
  const missingImages = [...images].filter(id => !sharedImage(id) && !asked.has(id));
  for (const id of [...missing, ...missingImages]) asked.add(id);
  if (!missing.length && !missingImages.length) return;
  const task = beginLoadTask("shared", "load.refs");
  try {
    await Promise.all([
      missing.length ? loadSharedTexturesById(missing) : undefined,
      missingImages.length ? loadSharedImagesById(missingImages) : undefined,
    ]);
  } finally {
    task.end();
  }
}

/** What the map references that is not registered yet and was not asked for before. */
function missing(map: GameMap, extraImages: readonly string[]) {
  const refs = mapSharedRefs(map, {
    propTextures: propTextureIds,
    floorOperableTexture,
    switchSpriteImages: switchSpriteImagesOf,
    doorTextures: (id) => { const type = doorType(id); return type ? [type.leaf, type.frame] : []; },
    doorSounds: (id) => doorSoundIds(doorType(id)?.sounds),
    tuning: textureTuning,
  });
  for (const actor of creatureSpawnActorRefs(map.id)) refs.actors.add(actor);
  addActorAttachmentAssets(map, refs.textures, refs.images);
  for (const id of extraImages) if (isSharedImageId(id)) refs.images.add(id);
  const fresh = (ids: Iterable<string>, known: (id: string) => boolean) => [...ids].filter(id => !asked.has(id) && !known(id));
  return {
    textures: fresh(refs.textures, id => !isSharedTextureId(id) ||
      (bundledTextures[id] ? !!sharedInfo(id) : isTextureSetId(id))),
    images: fresh(refs.images, id => bundledImages[id] ? (sharedImage(id)?.rev ?? 0) > bundledImages[id].rev : !!sharedImage(id)),
    props: fresh(refs.props, id => !bundledDefinitions.prop[id] && !!PROP_TYPES[id]),
    doors: fresh(refs.doors, id => !bundledDefinitions.door[id] && !!doorType(id)),
    actors: fresh(refs.actors, id => !bundledDefinitions.actor[id] && !!ACTOR_TYPES[id]),
    sounds: fresh(refs.sounds, id => bundledSounds[id] ? (sharedSample(id)?.rev ?? 0) > bundledSounds[id].rev : !!sharedSample(id)),
  };
}

/**
 * Loads the shared assets `map` references (and `extraImages`, e.g. the picture of an open interaction) that are
 * neither bundled nor registered. Cheap when there is nothing to do: one pass over the map.
 */
export async function loadSharedForMap(map: GameMap, extraImages: readonly string[] = []): Promise<void> {
  if (!sharedConfigured) return;
  const task = beginLoadTask("shared", "load.refs");
  try {
    await loadReferenced(map, extraImages);
  } finally {
    task.end();
  }
}

async function loadReferenced(map: GameMap, extraImages: readonly string[]): Promise<void> {
  void loadOnce("stories", map.world, () => loadSharedStories(map.world)).catch(error => console.warn("[story] Shared load failed", error));
  // just the one known light-settings folder: no store listing for a guest
  void loadOnce("lights", "common", () => loadSharedLightSettings()).catch(error => console.warn("[lights] Shared load failed", error));
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const need = missing(map, extraImages);
    const all = [...need.textures, ...need.images, ...need.props, ...need.doors, ...need.actors, ...need.sounds];
    if (!all.length) return;
    for (const id of all) asked.add(id);
    const settle = (work: Promise<unknown>) => work.catch((error) => console.warn("[shared] could not load what the map references:", error));
    const definitions = (ids: string[], load: (world: WorldId, set: ReadonlySet<string>) => Promise<void>) =>
      [...byWorld(ids)].map(([world, set]) => settle(load(world, set)));
    await Promise.all([
      settle(loadSharedTexturesById(need.textures)),
      settle(loadSharedImagesById(need.images)),
      ...definitions(need.props.filter(isSharedDefinitionId), loadSharedPropsById),
      ...definitions(need.doors.filter(isSharedDefinitionId), loadSharedDoorsById),
      ...definitions(need.actors.filter(isSharedDefinitionId), loadSharedActorsById),
      ...definitions(need.sounds, (world, ids) => loadSharedSounds(world, undefined, ids)),
    ]);
  }
}
