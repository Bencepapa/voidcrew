import { useMemo, useSyncExternalStore } from "react";
import { SAMPLE_IDS, SAMPLES, isSampleId } from "../audio/samples";
import { assetIsRetired, assetRetirementVersion, subscribeAssetRetirements } from "../editor/assetRetirements";
import { useSharedActorVersion } from "../editor/sharedActors";
import { builtinSoundWorld, useSharedSounds } from "../editor/sharedSounds";
import { useSharedPropVersion } from "../editor/sharedProps";
import { textureStatus, useTextureVersion } from "../editor/textureLibrary";
import { ACTOR_TYPES } from "../game/actors";
import { ITEM_TYPES } from "../game/items";
import { PROP_TYPES } from "../game/props";
import { assetInWorld, assetWorld, type WorldId } from "../game/worlds";
import { dictionaryText, hasKey, type Key } from "../i18n";
import { useSharedImages } from "../render/sharedImages";
import { TEXTURE_SETS } from "../render/textureSets";
import { assetTarget, type SearchAsset } from "./assetTargets";

const worldFor = (id: string) => assetInWorld(id, "fantasy") && assetInWorld(id, "scifi") ? undefined : assetWorld(id);
const retired = (kind: "prop" | "texture" | "actor" | "item", world: WorldId | undefined, id: string) =>
  assetIsRetired({ kind, world: world ?? assetWorld(id), id });
const translatedName = (name: string): Key | undefined => {
  const key = `assetTree.name.${name}`;
  return hasKey(key) && dictionaryText(key, "hu") !== undefined ? key : undefined;
};
const surfaceOrder = ["wall", "floor", "ceiling"] as const;
const surfaceTags = { wall: "fal", floor: "padló", ceiling: "plafon" };
const propTextureIds = (prop: object): string[] => (["texture", "textureB", "side", "top"] as const)
  .flatMap(key => { const id = (prop as Partial<Record<typeof key, unknown>>)[key]; return typeof id === "string" && id ? [id] : []; });

export function useAssetSearchTargets() {
  useSyncExternalStore(subscribeAssetRetirements, assetRetirementVersion);
  const props = useSharedPropVersion();
  const textures = useTextureVersion();
  const actors = useSharedActorVersion();
  const images = useSharedImages();
  const sounds = useSharedSounds();

  const propTargets = useMemo(() => Object.entries(PROP_TYPES).flatMap(([id, prop]) => {
    const world = worldFor(id);
    if (retired("prop", world, id)) return [];
    const tab = prop.kind === "pillar" || prop.kind === "chamfer" ? "pillar" :
      prop.kind === "billboard" || prop.kind === "cross" ? "billboard" : "3D";
    const tree = prop.kind === "fence" ? { group: "fence", entry: `fence:${prop.form}` } :
      prop.kind === "operable" ? { group: "operable", entry: id } : { group: "prop", entry: id, tab };
    const nameKey = prop.kind === "fence" ? `fence.${prop.form}` as Key : prop.name && prop.kind !== "blocker" ? undefined : translatedName(id);
    return [assetTarget({
      kind: "assetProp", id, name: prop.name ?? id, nameKey, world, category: prop.kind, tree,
      tags: ["prop", "tárgy", ...(prop.kind === "blocker" ? ["láthatatlan fal", "invisible wall"] : []), ...propTextureIds(prop), ...(prop.kind === "prism" ? ["csillag", "sokszög", "polygon", "star"] : [])],
    })];
  }), [props]);

  // (a prop's own texture is found through the prop: listing both only repeats the name)
  const textureTargets = useMemo(() => {
    const worn = new Set(Object.values(PROP_TYPES).flatMap(propTextureIds));
    return Object.entries(TEXTURE_SETS).flatMap(([id, texture]) => {
    const world = worldFor(id);
    if (textureStatus(id) === "new" || retired("texture", world, id)) return [];
    const kinds = [texture.kind].flat();
    const surface = surfaceOrder.find(kind => kinds.includes(kind));
    if (!surface && worn.has(id)) return [];
    return [assetTarget({
      kind: "assetTexture", id, name: texture.label, nameKey: translatedName(texture.label), world,
      category: kinds.join(" "), tags: ["texture", "textúra", ...surfaceOrder.filter(kind => kinds.includes(kind)).map(kind => surfaceTags[kind])],
      tree: surface ? { group: "texture", entry: `${surface}:${id}`, tab: surface } : undefined,
    })];
    });
  }, [textures, props]);

  const actorTargets = useMemo(() => Object.entries(ACTOR_TYPES).flatMap(([id, actor]) => {
    const world = worldFor(id);
    if (retired("actor", world, id)) return [];
    return [assetTarget({
      kind: "assetActor", id, name: actor.name, nameKey: translatedName(actor.name), world,
      category: "NPC", tags: ["actor", "szereplő"], tree: { group: "robot", entry: id },
    })];
  }), [actors]);

  const itemTargets = useMemo(() => Object.entries(ITEM_TYPES).flatMap(([id, item]) => {
    const world = worldFor(id);
    if (retired("item", world, id)) return [];
    const image = images.find(image => image.id === id);
    const name = image?.name || item.name;
    return [assetTarget({
      kind: "assetItem", id, name, nameKey: translatedName(name), world,
      category: image?.pickup?.category ?? item.category, tags: ["item", "pickup", "felszedhető", "tárgy"], tree: { group: "item", entry: id },
    })];
  }), [images]);

  const soundTargets = useMemo(() => {
    const overridden = new Map(sounds.filter(sample => isSampleId(sample.id)).map(sample => [sample.id, sample]));
    const builtins: SearchAsset[] = SAMPLE_IDS.flatMap(id => {
      if (assetIsRetired({ kind: "sound", world: builtinSoundWorld(id), id })) return [];
      const override = overridden.get(id);
      return [{
        kind: "assetSound", id, name: override?.name ?? SAMPLES[id].name,
        nameKey: override ? undefined : `sound.sample.${id}`,
        category: override?.category ?? SAMPLES[id].category,
        tree: { group: "sound", entry: `sample:${id}` }, tags: ["sound", "hang"],
      }];
    });
    const shared: SearchAsset[] = sounds.filter(({ id }) => !isSampleId(id)).map(({ id, name, world, category }) => ({
      kind: "assetSound", id, name, world, category, tree: { group: "sound", entry: id },
      tags: ["sound", "hang", dictionaryText(`sound.assets.category.${category}`, "hu") ?? ""],
    }));
    return [...builtins, ...shared].map(assetTarget);
  }, [sounds]);

  return useMemo(() => [...propTargets, ...textureTargets, ...actorTargets, ...itemTargets, ...soundTargets],
    [propTargets, textureTargets, actorTargets, itemTargets, soundTargets]);
}
