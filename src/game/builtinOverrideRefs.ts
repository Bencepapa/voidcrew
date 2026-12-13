// References inside the visible built-in overrides (draft, published or pulled):
// an overridden prop's textures, a built-in shop's items and portrait, a dialogue's
// shops, a story's items and shops, and a built-in texture's footstep sound.
// Pure: the editor's missing list and the release report both use it.

import { isSharedSampleId } from "../audio/soundDefinition";
import type { TextureTuning } from "../render/textureTuning";
import { propAppearanceTextureIds, propAttachmentAssetRefs } from "./builtinPropAppearance";
import { actorAttachmentAssetRefs, type ActorAttachmentFields } from "./actorAttachmentFields";
import type { Dialogue } from "./dialogue";
import { isSharedPickupId } from "./items";
import { isSharedImageId, isSharedTextureId } from "./mapSharedRefs";
import type { PropType } from "./props";
import { switchSoundIds } from "./switchSounds";
import { propSwitchSprite, switchSpriteIds } from "./switchSprite";
import type { ShopDef } from "./shop";
import { allNodes, parseStoryFile } from "./story/storyParse";

export type OverrideRefKind = "texture" | "image" | "portrait" | "item" | "sound" | "shop";

/** An asset id one of the built-in overrides names, and the override that names it. */
export interface OverrideRef {
  kind: OverrideRefKind;
  id: string;
  from: string;
}

export interface BuiltinOverrideContent {
  actors?: readonly { id: string; type: ActorAttachmentFields }[];
  props?: readonly { id: string; type: PropType }[];
  dialogues?: readonly { id: string; dialogue: Dialogue }[];
  shops?: readonly ShopDef[];
  stories?: readonly { id: string; twee: string }[];
  tunings?: readonly { id: string; tuning?: TextureTuning }[];
}

const add = (out: OverrideRef[], kind: OverrideRefKind, id: string | undefined, from: string) => {
  if (id) out.push({ kind, id, from });
};

/** Every reference the override content names (duplicates are kept per source). */
export function overrideReferences(content: BuiltinOverrideContent): OverrideRef[] {
  const out: OverrideRef[] = [];
  for (const { id, type } of content.actors ?? []) {
    for (const ref of actorAttachmentAssetRefs(type.attachments)) out.push({ ...ref, from: `actor:${id}` });
  }
  for (const { id, type } of content.props ?? []) {
    const from = `prop:${id}`;
    for (const image of switchSpriteIds(propSwitchSprite(type))) add(out, "image", image, from);
    for (const texture of propAppearanceTextureIds(type)) add(out, "texture", texture, from);
    if (type.kind === "operable" && type.floorAppearance?.texture && isSharedImageId(type.floorAppearance.texture)) {
      add(out, "image", type.floorAppearance.texture, from);
    }
    if (type.kind === "operable") for (const id of switchSoundIds(type.sounds)) add(out, "sound", id, from);
    if (type.kind === "billboard") {
      for (const ref of propAttachmentAssetRefs(type.attachments)) if (ref.kind === "item") out.push({ ...ref, from });
    }
  }
  for (const { id, dialogue } of content.dialogues ?? []) {
    for (const passage of Object.values(dialogue.passages)) {
      for (const command of passage.commands) if (command.kind === "shop") add(out, "shop", command.shop, `dialogue:${id}`);
    }
  }
  for (const shop of content.shops ?? []) {
    add(out, "portrait", shop.portrait, `shop:${shop.id}`);
    for (const entry of shop.stock) add(out, "item", entry.item, `shop:${shop.id}`);
  }
  for (const { id, twee } of content.stories ?? []) {
    const file = parseStoryFile(twee, id);
    for (const passage of Object.values(file.passages)) {
      for (const node of allNodes(passage.nodes)) {
        if (node.k !== "cmd") continue;
        const command = node.cmd;
        if (command.kind === "give" || command.kind === "take") add(out, "item", command.item, `story:${id}`);
        else if (command.kind === "shop") add(out, "shop", command.shop, `story:${id}`);
      }
    }
  }
  for (const { id, tuning } of content.tunings ?? []) add(out, "sound", tuning?.footstepSound, `texture:${id}`);
  return out;
}

// Missing shared content is a shared id that is named but is not registered (retired, not pulled, or still loading).
// A built-in id is never "missing" this way; a shop's stock can name a rule id ("weapon:x") that is not an asset.
const sharedRef = (ref: OverrideRef) => {
  switch (ref.kind) {
    case "texture": return isSharedTextureId(ref.id);
    case "image": case "portrait": return isSharedImageId(ref.id);
    case "item": return isSharedPickupId(ref.id);
    case "sound": return isSharedSampleId(ref.id);
    case "shop": return true;
  }
};

/** The shared references that are named by the overrides but are not present (one row per kind and id). */
export function missingOverrideReferences(
  content: BuiltinOverrideContent, known: (ref: OverrideRef) => boolean,
): OverrideRef[] {
  const seen = new Set<string>();
  return overrideReferences(content).filter(ref => {
    const key = ref.kind + ":" + ref.id;
    if (seen.has(key) || !sharedRef(ref) || known(ref)) return false;
    seen.add(key);
    return true;
  });
}
