import { sharedSample, isSharedSampleId } from "../audio/sharedSamples";
import { ACTOR_TYPES } from "../game/actors";
import { mapSharedRefs } from "../game/mapSharedRefs";
import { PROP_TYPES } from "../game/props";
import type { GameMap } from "../game/types";
import { sharedImage } from "../render/sharedImages";
import { isTextureSetId } from "../render/textureSets";
import { doorType } from "./sharedDoorTypes";

export function missingSharedAssets(map: GameMap) {
  const refs = mapSharedRefs(map, {
    propTextures: id => {
      const prop = PROP_TYPES[id];
      if (!prop || !("texture" in prop)) return [];
      return prop.kind === "prism" ? [prop.texture, prop.textureB] : [prop.texture];
    },
    doorTextures: id => {
      const door = doorType(id);
      return door ? [door.leaf, door.frame] : [];
    },
  });
  const sounds = new Set(map.sounds?.map(sound => sound.sample).filter(isSharedSampleId));
  return [
    ...[...refs.textures].filter(id => !isTextureSetId(id)),
    ...[...refs.images].filter(id => id !== map.textures?.sky && !sharedImage(id)),
    ...[...refs.props].filter(id => !PROP_TYPES[id]),
    ...[...refs.doors].filter(id => !doorType(id)),
    ...[...refs.actors].filter(id => !ACTOR_TYPES[id]),
    ...[...sounds].filter(id => !sharedSample(id)),
  ];
}
