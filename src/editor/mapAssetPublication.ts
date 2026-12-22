import { sharedSample } from "../audio/sharedSamples";
import { readSoundDefinition } from "../audio/soundDefinition";
import { ACTOR_TYPES } from "../game/actors";
import { commonRepoBuiltin, repoDialogues } from "../game/commonRepo";
import { buildDialogueCatalog } from "../game/dialogueCatalogCore";
import { worldOfAssetId } from "../game/mapSharedRefs";
import { doorSoundIds } from "../game/doorSounds";
import { floorOperableTexture, PROP_TYPES } from "../game/props";
import { propSwitchSprite, switchSpriteIds } from "../game/switchSprite";
import { leverSkinTextures } from "../game/leverSkin";
import { getBundledShops, getSharedShops } from "../game/shopCatalog";
import { bundledTextures } from "../game/sharedBuiltins";
import type { GameMap } from "../game/types";
import { t } from "../i18n";
import { sharedImage } from "../render/sharedImages";
import { isTextureSetId } from "../render/textureSets";
import { textureTuning } from "../render/textureTuning";
import { assetIsRetired } from "./assetRetirements";
import { dialogueDraftsReady, getDialogueDrafts } from "./dialogueDrafts";
import { deleteSoundDraft, getSoundDrafts, loadSoundDrafts } from "./soundDrafts";
import { loadOnce } from "./loadGate";
import { mapAssetState, type MapAssetIssue, type MapAssetKind } from "./mapAssetState";
import { mapOverrideRefs } from "./missingSharedAssets";
import { getActorDrafts, loadActorDrafts, loadSharedActorsById, publishActor } from "./sharedActors";
import { refreshAssetRetirements } from "./sharedAssetDeletion";
import { getSharedDialogueSources, loadSharedDialogues, loadSharedShops, publishDialogue, publishShop } from "./sharedCommon";
import { doorType, getDoorDrafts, loadSharedDoorsById, publishDoor } from "./sharedDoorTypes";
import { getImageDrafts, imageDrafts, loadSharedImagesById, publishImage } from "./sharedImages";
import { getPropDrafts, loadSharedPropsById, propTextureId, publishProp } from "./sharedProps";
import { loadSharedSounds, publishSharedSound } from "./sharedSounds";
import { loadSharedTexturesById, publishDrafts } from "./sharedTextures";
import { getShopDrafts, shopDraftsReady } from "./shopDrafts";
import { shopFromDraft } from "./shopEdit";
import type { SoundDraft } from "./soundDraft";
import { draftById, draftId, draftsReady, getDrafts } from "./textureDrafts";
import { sharedInfo } from "./textureLibrary";

type PublishDraft = () => Promise<unknown>;
const publishOrder: readonly MapAssetKind[] = ["sound", "image", "texture", "prop", "door", "actor", "shop", "dialogue"];

function inspect(map: GameMap, soundDrafts: readonly SoundDraft[]) {
  const propDrafts = new Map(getPropDrafts().map(draft => [draft.id, draft]));
  const doorDrafts = new Map(getDoorDrafts().map(draft => [draft.id, draft]));
  const shopDrafts = new Map(getShopDrafts().map(draft => [draft.id, draft]));
  const dialogueDrafts = getDialogueDrafts().filter(draft => !draft.world);
  const shops = new Map([...getBundledShops(), ...getSharedShops()]);
  const dialogues = buildDialogueCatalog(
    [...repoDialogues].filter(([id]) => commonRepoBuiltin("dialogue", id) || !assetIsRetired({ kind: "dialogue", id }))
      .map(([id, twee]) => ({ id, twee })),
    getSharedDialogueSources(),
  );
  const localDialogues = buildDialogueCatalog(dialogueDrafts);
  const prop = (id: string) => PROP_TYPES[id] ?? propDrafts.get(id)?.definition;
  const door = (id: string) => doorType(id) ?? doorDrafts.get(id)?.definition;

  const draftActions: Record<MapAssetKind, Map<string, PublishDraft>> = {
    texture: new Map(getDrafts().map(draft => {
      const id = draftId(draft);
      const owner = propDrafts.get(id.replace("_shared_", "_prop_"));
      const name = owner && !PROP_TYPES[owner.id] && id === propTextureId(owner.id) && owner.definition.texture === id
        ? owner.definition.name?.trim() || draft.name : draft.name;
      return [id, () => publishDrafts([{ ...draft, name }], (d, theirs) =>
        window.confirm(t("assetManager.conflict", { name: d.name, mine: d.baseRev, theirs })))];
    })),
    prop: new Map(getPropDrafts().map(draft => [draft.id, () => publishProp(draft)])),
    door: new Map(getDoorDrafts().map(draft => [draft.id, () => publishDoor(draft)])),
    actor: new Map(getActorDrafts().map(draft => [draft.id, () => publishActor(draft)])),
    image: new Map(getImageDrafts().map(draft => [draft.id, () => publishImage(draft)])),
    shop: new Map(getShopDrafts().map(draft => [draft.id, () => publishShop(shopFromDraft(draft))])),
    dialogue: new Map(dialogueDrafts.filter(draft => localDialogues.has(draft.id))
      .map(draft => [draft.id, () => publishDialogue(draft.id, draft.name, draft.twee)])),
    sound: new Map(soundDrafts.map(draft => [draft.id, async () => {
      const definition = readSoundDefinition(draft);
      if (!definition || !draft.blob) throw new Error(t("sound.assets.badFile"));
      await publishSharedSound(draft.world, draft.id, definition, draft.blob);
      await deleteSoundDraft(draft.id);
    }])),
  };

  const published: Record<MapAssetKind, (id: string) => unknown> = {
    texture: id => !assetIsRetired({ kind: "texture", id, world: worldOfAssetId(id) }) &&
      (sharedInfo(id) || (bundledTextures[id] || !draftById(id)) && isTextureSetId(id)),
    prop: id => PROP_TYPES[id],
    door: doorType,
    actor: id => ACTOR_TYPES[id],
    image: sharedImage,
    sound: sharedSample,
    shop: id => shops.has(id),
    dialogue: id => dialogues.has(id),
  };

  const issues = mapAssetState(map, {
    floorOperableTexture,
    switchSpriteImages: spec => switchSpriteIds(propSwitchSprite(prop(spec.prop), spec.operable?.switchSprite)),
    propTextures: id => {
      const type = prop(id);
      if (type?.kind === "operable" && type.model === "lever") return leverSkinTextures(type.leverSkin);
      if (!type || !("texture" in type)) return [];
      return type.kind === "prism" ? [type.texture, type.textureB] : [type.texture];
    },
    doorTextures: id => {
      const type = door(id);
      return type ? [type.leaf, type.frame] : [];
    },
    doorSounds: id => doorSoundIds(door(id)?.sounds),
    tuning: id => {
      const draft = draftById(id);
      if (!draft) return textureTuning(id);
      if (!published.texture(id)) return draft.tuning;
      const info = sharedInfo(id);
      return info ? info.meta?.tuning : bundledTextures[id]?.tuning;
    },
    extraRefs: value => mapOverrideRefs(value, () => false, {
      prop,
      actor: id => getActorDrafts().find(draft => draft.id === id) ?? ACTOR_TYPES[id],
      dialogue: id => (dialogues.get(id) ?? localDialogues.get(id))?.dialogue,
      shop: id => {
        const draft = shopDrafts.get(id);
        return shops.get(id) ?? (draft && shopFromDraft(draft));
      },
    }).map(({ id, kind }) => ({ id, kind: kind === "portrait" || kind === "item" ? "image" : kind })),
    isPublished: ({ kind, id }) => !!published[kind](id),
    hasDraft: ({ kind, id }) => draftActions[kind].has(id),
  });
  return { issues, draftActions };
}

async function loadReferencedAssets(issues: MapAssetIssue[]) {
  const ids = (kind: MapAssetKind) => issues.filter(issue => issue.kind === kind).map(issue => issue.id);
  const definitions = (kind: MapAssetKind, load: typeof loadSharedPropsById) => {
    const refs = ids(kind);
    return (["fantasy", "scifi"] as const).map(world => load(world, new Set(refs.filter(id => worldOfAssetId(id) === world))));
  };
  await Promise.all([
    loadSharedTexturesById(ids("texture")),
    loadSharedImagesById(ids("image")),
    ...definitions("prop", loadSharedPropsById),
    ...definitions("door", loadSharedDoorsById),
    ...definitions("actor", loadSharedActorsById),
    ...definitions("sound", (world, refs) => refs.size ? loadSharedSounds(world, undefined, refs) : Promise.resolve()),
    ids("shop").length && loadOnce("shops", "common", () => loadSharedShops(), true),
    ids("dialogue").length && loadOnce("dialogues", "common", () => loadSharedDialogues(), true),
  ]);
}

export async function checkMapPublication(map: GameMap, withAssets: boolean): Promise<MapAssetIssue[]> {
  await Promise.all([
    loadSoundDrafts().catch(() => undefined),
    draftsReady, imageDrafts(), loadActorDrafts().catch(() => undefined), shopDraftsReady, dialogueDraftsReady, refreshAssetRetirements(),
  ]);
  const soundDrafts = getSoundDrafts();
  const checked = new Set<string>();
  let plan = inspect(map, soundDrafts);
  while (true) {
    const unresolved = plan.issues.filter(({ kind, id }) => !checked.has(kind + ":" + id));
    if (!unresolved.length) break;
    for (const { kind, id } of unresolved) checked.add(kind + ":" + id);
    await loadReferencedAssets(unresolved);
    plan = inspect(map, soundDrafts);
  }
  if (!withAssets || plan.issues.some(issue => issue.state === "missing")) return plan.issues;

  for (const kind of publishOrder) {
    for (const issue of plan.issues.filter(issue => issue.kind === kind)) {
      await plan.draftActions[kind].get(issue.id)!();
      const remaining = inspect(map, soundDrafts).issues;
      if (remaining.some(ref => ref.state === "missing" || ref.kind === kind && ref.id === issue.id)) return remaining;
    }
  }
  return inspect(map, soundDrafts).issues;
}
