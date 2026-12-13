// Which shared (store) assets a map references by id. Pure: the editor's on-demand loader uses it, so a guest
// fetches exactly what the current map needs and nothing else (see editor/guestShared.ts).
//
// An id says what it is: `<world>_shared_<uuid>` a texture, `<world>_<decal|item|portrait|sky>_<uuid>` an image,
// `<world>_<prop|door|actor>_<uuid>` a definition, `<world>_sound_<uuid>` a sound (the map's music or an emitter's
// sample). A prop's or a door type's own textures are known only once
// its definition is loaded, so the caller asks again afterwards (the lookups below answer for what is loaded).

import type { GameMap, PropSpec } from "./types";
import { isSharedSampleId } from "../audio/soundDefinition";
import { DOOR_SOUND_KINDS } from "./doorSounds";
import { switchSoundIds } from "./switchSounds";
import { resolveSwitchSprite, switchSpriteIds } from "./switchSprite";

export interface SharedRefs {
  textures: Set<string>;
  images: Set<string>;
  props: Set<string>;
  doors: Set<string>;
  actors: Set<string>;
  sounds: Set<string>;
}

export interface RefLookups {
  /** The textures a loaded prop definition wears. */
  propTextures: (propId: string, override?: string) => readonly (string | undefined)[];
  /** The resolved texture set or image on a floor-style pressure plate or trap. */
  floorOperableTexture?: (spec: PropSpec) => string | undefined;
  switchSpriteImages?: (spec: PropSpec) => readonly string[];
  /** The leaf and frame textures of a loaded door type. */
  doorTextures: (typeId: string) => readonly (string | undefined)[];
  /** The sample ids a loaded door type plays (its doors' sounds). */
  doorSounds?: (typeId: string) => readonly (string | undefined)[];
  /** A texture's tuning (a floor texture's footstep override rides in it). */
  tuning?: (textureId: string) => { footstepSound?: string } | undefined;
}

const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const TEXTURE = /^(?:fantasy|scifi)_shared_[A-Za-z0-9_-]+$/;
const IMAGE = new RegExp(`^(?:fantasy|scifi)_(?:decal|item|portrait|sky)_${UUID}$`);
const PROP = new RegExp(`^(?:fantasy|scifi)_prop_${UUID}$`);
const DOOR = new RegExp(`^(?:fantasy|scifi)_door_${UUID}$`);
const ACTOR = new RegExp(`^(?:fantasy|scifi)_actor_${UUID}$`);

export const isSharedTextureId = (id: string) => TEXTURE.test(id);
export const isSharedImageId = (id: string) => IMAGE.test(id);
export const isSharedDefinitionId = (id: string) => PROP.test(id) || DOOR.test(id) || ACTOR.test(id);

/** Every shared id the map uses, by kind (the first loading picture only: not those of the maps it links to). */
export function mapSharedRefs(map: GameMap, lookups: RefLookups): SharedRefs {
  const refs: SharedRefs = { textures: new Set(), images: new Set(), props: new Set(), doors: new Set(), actors: new Set(), sounds: new Set() };
  const texture = (id: string | undefined) => { if (id && TEXTURE.test(id)) refs.textures.add(id); };
  const image = (id: string | undefined) => { if (id && IMAGE.test(id)) refs.images.add(id); };
  const sound = (id: string | undefined) => { if (isSharedSampleId(id)) refs.sounds.add(id); };
  const interaction = (value: { kind: string; image?: string; portrait?: string } | undefined) => {
    if (value?.kind === "image") image(value.image);
    else image(value?.portrait);
  };
  // a floor texture's own footstep sound (a texture override is a shared sound the map then needs)
  const footstep = (textureId: string | undefined) => {
    const id = textureId ? lookups.tuning?.(textureId)?.footstepSound : undefined;
    if (isSharedSampleId(id)) refs.sounds.add(id);
  };
  const deckFloor = typeof map.textures?.floor === "string" ? map.textures.floor : undefined;

  for (const id of Object.values(map.textures ?? {})) if (typeof id === "string") texture(id);
  for (const f of map.faceLevels ?? []) texture(f.texture);
  // (painted cells: one pass over the grid)
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
    texture(map.floorAt?.(x, y));
    texture(map.wallTextureAt?.(x, y));
    texture(map.ceilingTextureAt?.(x, y));
    if (map.faceTextureAt) for (const side of ["N", "E", "S", "W"] as const) texture(map.faceTextureAt(x, y, side));
    footstep(map.floorAt?.(x, y) || deckFloor || "floor1");
  }
  footstep(deckFloor || "floor1");

  for (const spec of map.props ?? []) {
    if (PROP.test(spec.prop)) refs.props.add(spec.prop);
    for (const id of lookups.propTextures(spec.prop, spec.texture)) texture(id);
    texture(spec.fence?.top);
    texture(spec.fence?.deco?.texture);
    texture(spec.texture);
    const tile = lookups.floorOperableTexture
      ? lookups.floorOperableTexture(spec)
      : spec.operable?.look !== "box" ? spec.operable?.texture : undefined;
    texture(tile);
    image(tile);
    for (const id of lookups.switchSpriteImages?.(spec) ?? switchSpriteIds(resolveSwitchSprite(undefined, spec.operable?.switchSprite))) image(id);
    for (const loot of spec.loot ?? []) image(loot.item);
    for (const id of switchSoundIds(spec.operable?.sounds)) sound(id);
    interaction(spec.interaction);
  }
  for (const spec of map.doors ?? []) {
    texture(spec.leafTexture);
    texture(spec.frameTexture);
    for (const kind of DOOR_SOUND_KINDS) sound(spec.sounds?.[kind]);
    if (spec.type && DOOR.test(spec.type)) {
      refs.doors.add(spec.type);
      for (const id of lookups.doorTextures(spec.type)) texture(id);
      for (const id of lookups.doorSounds?.(spec.type) ?? []) sound(id);
    }
    interaction(spec.interaction);
  }
  for (const spec of map.actors ?? []) {
    if (ACTOR.test(spec.actor)) refs.actors.add(spec.actor);
    image(spec.portrait);
  }
  for (const spec of map.creatures ?? []) if (ACTOR.test(spec.actor)) refs.actors.add(spec.actor);
  for (const spec of map.decals ?? []) {
    image(spec.decal);
    interaction(spec.interaction);
  }
  for (const spec of map.items ?? []) {
    image(spec.item);
    interaction(spec.interaction);
  }
  for (const spec of map.sounds ?? []) sound(spec.sample);
  sound(map.music?.sound);
  for (const target of map.wallInteractions ?? []) interaction(target.interaction);
  image(map.loadingImage);
  image(map.horizonBand?.image);
  // the map's sky: a shared sky id is an image (a built-in name or a texture-like value matches nothing)
  image(map.textures?.sky);
  return refs;
}

/** The world an asset id belongs to (its prefix). */
export const worldOfAssetId = (id: string): "fantasy" | "scifi" => id.startsWith("scifi_") ? "scifi" : "fantasy";
