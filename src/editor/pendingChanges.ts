// Every local change of the Asset Manager that is not published yet, from all the draft stores, in one list:
// what the yellow bar counts, and what "Publish all" publishes.
import { ACTOR_TYPES } from "../game/actors";
import { bundledTextures } from "../game/sharedBuiltins";
import { PROP_TYPES } from "../game/props";
import { assetWorld, type WorldId } from "../game/worlds";
import { t, type Key } from "../i18n";
import type { Sample } from "./AssetManager";
import { publishDefinitionDraft, useBuiltinDefinitions } from "./BuiltinDefinitionActions";
import { discardBuiltinDefinitionDraft, getBuiltinDefinitionDrafts } from "./builtinDefinitionState";
import { confirmBuiltinPublish } from "./builtinTexturePanel";
import { deleteDialogueDraft, dialogueDraftKey, useDialogueDrafts } from "./dialogueDrafts";
import { dialogueUnchanged, publishDialogueDraft, publishShopDraft, shopUnchanged, stableJson } from "./publishCommonDrafts";
import { discardActorDraft, publishActor, useActorDrafts } from "./sharedActors";
import { publishBuiltinDraft } from "./sharedBuiltinTextures";
import { discardDoorDraft, publishDoor, useDoorDrafts } from "./sharedDoorTypes";
import { discardImageDraft, publishImage, useImageDrafts } from "./sharedImages";
import { discardPropDraft, getPropDrafts, publishedPropDefinition, publishProp, usePropDrafts, useSharedPropVersion } from "./sharedProps";
import { publishDrafts } from "./sharedTextures";
import { deleteShopDraft, useShopDrafts } from "./shopDrafts";
import { deleteSoundDraft, publishSoundDraft, useSoundDrafts } from "./soundDrafts";
import { DEFAULT_LIGHT_SETTINGS, lightSettingsEqual } from "../game/lightSourceConfig";
import {
  discardLightSourceSettingsDraft, getLightSettingsDraft, publishLightSourceSettingsDraft, useLightSourceSettingsState,
} from "./lightSourceSettings";
import { discardDraft, draftById, draftId, isPropTexture, useDrafts, type TextureDraft } from "./textureDrafts";

export interface PendingChange {
  key: string;
  kind: Key;
  name: string;
  // where "Jump to" goes
  sample: Sample;
  id: string;
  world?: WorldId;
  // the draft says what is already published: not counted, only offered to discard
  unchanged?: boolean;
  // false: not published because the person said no
  publish: () => Promise<boolean>;
  discard: () => unknown;
}

async function publishTexture(draft: TextureDraft) {
  const ask = (d: TextureDraft, theirs: number) => window.confirm(t("assetManager.conflict", { name: d.name || t("assetManager.untitled"), theirs, mine: d.baseRev }));
  if (draft.builtin) return await confirmBuiltinPublish(draft) && !!await publishBuiltinDraft(draft, theirs => ask(draft, theirs));
  return (await publishDrafts([draft], ask)).published.length > 0;
}

// (listed in the order "Publish all" goes: what others refer to first)
export function usePendingChanges(): PendingChange[] {
  const textures = useDrafts();
  const images = useImageDrafts();
  const sounds = useSoundDrafts();
  const props = usePropDrafts();
  const doors = useDoorDrafts();
  const actors = useActorDrafts();
  const shops = useShopDrafts();
  const dialogues = useDialogueDrafts();
  const lightSources = useLightSourceSettingsState();
  useBuiltinDefinitions();
  useSharedPropVersion();
  const named = (name: string | undefined) => name?.trim() || t("assetManager.untitled");
  return [
    // (a prop's own texture is published with its prop)
    ...textures.filter(d => d.builtin || !isPropTexture(d.kinds) || !props.some(prop => prop.definition.texture === draftId(d))).map((d): PendingChange => ({
      key: "texture:" + d.uuid, kind: "assetManager.pending.texture", name: named(d.name), sample: "material", id: draftId(d), world: d.world,
      publish: () => publishTexture(draftById(draftId(d)) ?? d),
      discard: () => discardDraft(d.uuid, true),
    })),
    ...images.map((d): PendingChange => ({
      key: "image:" + d.id, name: named(d.name), world: d.world, unchanged: d.unchanged,
      kind: d.type === "decal" ? "assetManager.pending.decal" : d.type === "item" ? "assetManager.pending.pickup" : d.type === "sky" ? "assetManager.pending.sky" : "assetManager.pending.still",
      sample: d.type === "decal" ? "prop" : d.type === "item" ? "item" : d.type === "sky" ? "sky" : "still",
      id: d.type === "decal" ? "decal:" + d.id : d.id,
      publish: () => publishImage(d), discard: () => discardImageDraft(d.id),
    })),
    ...sounds.map((d): PendingChange => ({
      key: "sound:" + d.id, kind: "assetManager.pending.sound", name: named(d.name), sample: "sound", id: d.id, world: d.world,
      publish: () => publishSoundDraft(d), discard: () => deleteSoundDraft(d.id),
    })),
    ...props.map((d): PendingChange => ({
      key: "prop:" + d.id, kind: "assetManager.pending.prop", name: named(d.definition.name), sample: "prop", id: d.id, world: d.world,
      unchanged: stableJson(publishedPropDefinition(d)) === stableJson(d.definition) && !textures.some(texture => draftId(texture) === d.definition.texture && !Object.hasOwn(bundledTextures, d.definition.texture)),
      publish: async () => { await publishProp(d); return !getPropDrafts().some(row => row.id === d.id); }, discard: () => discardPropDraft(d.id),
    })),
    ...doors.map((d): PendingChange => ({
      key: "door:" + d.id, kind: "assetManager.pending.door", name: named(d.definition.name), sample: "door", id: d.id, world: d.world,
      publish: async () => { await publishDoor(d); return true; }, discard: () => discardDoorDraft(d.id),
    })),
    ...actors.map((d): PendingChange => ({
      key: "actor:" + d.id, kind: "assetManager.pending.npc", name: named(d.name || ACTOR_TYPES[d.id]?.name), sample: "actor", id: d.id, world: d.world,
      publish: async () => { await publishActor(d); return true; }, discard: () => discardActorDraft(d.id),
    })),
    ...getBuiltinDefinitionDrafts().map((d): PendingChange => {
      const name = named(d.appearance.name ?? (d.kind === "actors" ? ACTOR_TYPES : PROP_TYPES)[d.id]?.name ?? d.id);
      return {
        key: d.kind + ":" + d.id, kind: d.kind === "actors" ? "assetManager.pending.npc" : "assetManager.pending.prop", name,
        sample: d.kind === "actors" ? "actor" : "prop", id: d.id, world: assetWorld(d.id),
        publish: () => publishDefinitionDraft(d, name), discard: () => discardBuiltinDefinitionDraft(d.kind, d.id),
      };
    }),
    ...shops.map((d): PendingChange => ({
      key: "shop:" + d.id, kind: "assetManager.pending.shop", name: named(d.name), sample: "shop", id: d.id, unchanged: shopUnchanged(d),
      publish: async () => await publishShopDraft(d) !== undefined, discard: () => deleteShopDraft(d.id),
    })),
    ...dialogues.map((d): PendingChange => ({
      key: "dialogue:" + (d.world ?? "") + "/" + d.id, kind: d.world ? "assetManager.pending.story" : "assetManager.pending.dialogue",
      name: named(d.name || d.id), sample: "dialogue", id: dialogueDraftKey(d.id, d.world), world: d.world, unchanged: dialogueUnchanged(d),
      publish: async () => await publishDialogueDraft(d) !== undefined, discard: () => deleteDialogueDraft(d.id, d.world),
    })),
    ...(lightSources.draft ? [{
      key: "lights:" + "sources", kind: "assetManager.pending.light" as const, name: t("assetManager.lights.title"),
      sample: "lights" as const, id: "torch",
      unchanged: lightSettingsEqual(lightSources.draft, lightSources.shared ?? DEFAULT_LIGHT_SETTINGS),
      publish: async () => { await publishLightSourceSettingsDraft(); return !getLightSettingsDraft(); },
      discard: () => discardLightSourceSettingsDraft(),
    }] : []),
  ];
}
