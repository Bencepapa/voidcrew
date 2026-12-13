import { sharedSample } from "../audio/sharedSamples";
import { textureTuning } from "../render/textureTuning";
import { ACTOR_TYPES } from "../game/actors";
import type { ActorAttachmentFields } from "../game/actorAttachmentFields";
import { missingOverrideReferences, type OverrideRef } from "../game/builtinOverrideRefs";
import { getDialogue } from "../game/dialogueCatalog";
import { ITEM_TYPES } from "../game/items";
import { mapSharedRefs } from "../game/mapSharedRefs";
import { floorOperableTexture, PROP_TYPES, switchSpriteImagesOf } from "../game/props";
import { leverSkinTextures } from "../game/leverSkin";
import { doorSoundIds } from "../game/doorSounds";
import { getShopDef, getShopIds } from "../game/shopCatalog";
import { simpleShopRefs } from "../game/simpleShop";
import type { GameMap } from "../game/types";
import { sharedImage } from "../render/sharedImages";
import { isTextureSetId } from "../render/textureSets";
import { doorType } from "./sharedDoorTypes";

export function missingSharedAssets(map: GameMap) {
  const refs = mapSharedRefs(map, {
    floorOperableTexture,
    switchSpriteImages: switchSpriteImagesOf,
    propTextures: id => {
      const prop = PROP_TYPES[id];
      if (prop?.kind === "operable" && prop.model === "lever") return leverSkinTextures(prop.leverSkin);
      if (!prop || !("texture" in prop)) return [];
      return prop.kind === "prism" ? [prop.texture, prop.textureB] : [prop.texture];
    },
    doorTextures: id => {
      const door = doorType(id);
      return door ? [door.leaf, door.frame] : [];
    },
    doorSounds: id => doorSoundIds(doorType(id)?.sounds),
    tuning: textureTuning,
  });
  // (the map's music is checked separately, see musicProblem; the rest here, footstep overrides included)
  const sounds = new Set([...refs.sounds].filter(id => id !== map.music?.sound));
  const missing: string[] = [
    ...[...refs.textures].filter(id => !isTextureSetId(id)),
    ...[...refs.images].filter(id => id !== map.textures?.sky && !sharedImage(id)),
    ...[...refs.props].filter(id => !PROP_TYPES[id]),
    ...[...refs.doors].filter(id => !doorType(id)),
    ...[...refs.actors].filter(id => !ACTOR_TYPES[id]),
    ...[...sounds].filter(id => !sharedSample(id)),
  ];

  const shopIds = getShopIds();
  const known = (ref: OverrideRef): boolean => {
    if (ref.kind === "texture") return isTextureSetId(ref.id);
    if (ref.kind === "image" || ref.kind === "portrait") return !!sharedImage(ref.id);
    if (ref.kind === "item") return !!ITEM_TYPES[ref.id];
    if (ref.kind === "sound") return !!sharedSample(ref.id);
    return shopIds.has(ref.id);
  };
  const overrides = mapOverrideRefs(map, known).map(ref => ref.id);
  return [...new Set([...missing, ...overrides])];
}

export function mapOverrideRefs(map: GameMap, known: (ref: OverrideRef) => boolean, lookups: {
  prop: (id: string) => (typeof PROP_TYPES)[string] | undefined;
  actor?: (id: string) => ActorAttachmentFields | undefined;
  dialogue: typeof getDialogue;
  shop: typeof getShopDef;
} = {
  prop: (id: string) => PROP_TYPES[id],
  dialogue: getDialogue,
  shop: getShopDef,
}) {
  const actorIds = new Set([...(map.actors ?? []), ...(map.creatures ?? [])].map(spec => spec.actor));
  const actors = [...actorIds].flatMap(id => {
    const type = lookups.actor ? lookups.actor(id) : ACTOR_TYPES[id];
    return type ? [{ id, type }] : [];
  });
  const propIds = new Set((map.props ?? []).map(spec => spec.prop));
  const props = [...propIds].flatMap(id => {
    const type = lookups.prop(id);
    return type ? [{ id, type }] : [];
  });
  const dialogues = new Map<string, NonNullable<ReturnType<typeof getDialogue>>>();
  const shops = new Map<string, NonNullable<ReturnType<typeof getShopDef>>>();
  const addShop = (id: string | undefined) => {
    const shop = id ? lookups.shop(id) : undefined;
    if (shop) shops.set(shop.id, shop);
  };
  for (const ref of simpleShopRefs(map)) addShop(ref.shop);
  for (const actor of map.actors ?? []) {
    if (!actor.dialogue) continue;
    const dialogue = lookups.dialogue(actor.dialogue.library);
    if (!dialogue) continue;
    dialogues.set(dialogue.id, dialogue);
    for (const passage of Object.values(dialogue.passages)) {
      for (const command of passage.commands) if (command.kind === "shop") addShop(command.shop);
    }
  }
  return missingOverrideReferences({
    actors,
    props,
    dialogues: [...dialogues].map(([id, dialogue]) => ({ id, dialogue })),
    shops: [...shops.values()],
  }, known);
}
