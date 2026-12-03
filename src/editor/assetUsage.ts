import { getDialogueLibraries } from "../game/dialogueCatalog";
import { PROP_TYPES } from "../game/props";
import { getBundledShops, getSharedShops } from "../game/shopCatalog";
import { getStorySources } from "../story/load";
import { worldOfMap } from "../game/worlds";
import type { MapFile } from "../game/mapFormat";
import { findAssetUsage, type AssetTarget, type UsageSource } from "./assetDeletionLogic";
import { allMapDrafts } from "./mapDrafts";
import { mapFile, mapIds } from "./mapStore";
import { sharedConfigured, sharedRequest, sharedToken } from "./sharedAuth";
import { getSharedDialogueSources } from "./sharedCommon";
import { getDoorDrafts, getDoorCatalog } from "./sharedDoorTypes";
import { readSharedMapHeads } from "./sharedMapHeads";
import { getPropDrafts } from "./sharedProps";
import { getDialogueDrafts } from "./dialogueDrafts";
import { getShopDrafts } from "./shopDrafts";
import { draftId, getDrafts } from "./textureDrafts";
import { textureTuningSnapshot } from "../render/textureTuning";

const worlds = ["fantasy", "scifi"] as const;

async function localMaps() {
  const maps = new Map(mapIds().map(key => [key, mapFile(key)]));
  for (const draft of await allMapDrafts().catch(() => [])) maps.set(draft.id, draft.file as MapFile);
  return maps;
}

export async function inspectLocalTextureUsage(id: string): Promise<string[]> {
  const [{ parseMap }, { mapUsesTexture }, maps] = await Promise.all([import("../game/mapFormat"), import("./textureLibrary"), localMaps()]);
  const sources: UsageSource[] = [];
  for (const [key, file] of maps) {
    if (!file) continue;
    let implicit = false;
    try { implicit = mapUsesTexture(parseMap(key, file), id); } catch { /* a partial draft still has explicit references */ }
    sources.push({ group: "localMap", label: `${file.name || key} (${worldOfMap(key)}/${key})`, content: implicit ? id : file });
  }
  return findAssetUsage(id, sources).map(hit => hit.label);
}

export async function inspectLocalMediaUsage(id: string) {
  const maps = await localMaps();
  return findAssetUsage(id, [...maps].flatMap(([key, file]) => file ? [{
    group: "localMap", label: `${file.name || key} (${worldOfMap(key)}/${key})`, content: file,
  }] : [])).map(hit => hit.label);
}

export async function inspectAssetUsage(target: AssetTarget, signal: AbortSignal) {
  const sources: UsageSource[] = [];
  let incomplete = false;
  const addMap = (group: "localMap" | "publishedMap", id: string, file: MapFile, title?: string) =>
    sources.push({ group, label: `${title || file.name || id} (${id})`, content: file });
  const addAsset = (owner: string, content: unknown, name?: string) =>
    sources.push({ group: "asset", owner, label: name && name !== owner ? `${name} (${owner})` : owner, content });

  for (const id of mapIds()) {
    const file = mapFile(id);
    if (file) addMap("localMap", `${worldOfMap(id)}/${id}`, file);
  }
  for (const draft of await allMapDrafts()) addMap("localMap", `${worldOfMap(draft.id)}/${draft.id}`, draft.file as MapFile);
  // A pulled or published built-in texture's tuning (and with it a footstep sound) is
  // installed by the texture registry; load it before the tuning table is read.
  await import("./textureLibrary").catch(() => undefined);
  const { builtinPropDraft, loadBuiltinDefinitionDrafts } = await import("./builtinDefinitionState");
  await loadBuiltinDefinitionDrafts().catch(() => undefined);
  // a texture's tuning can name a footstep sound (built-in, shared and drafted textures alike)
  for (const [id, tuning] of Object.entries(textureTuningSnapshot())) addAsset(id, tuning, id);
  for (const draft of getDrafts()) if (draft.tuning) addAsset(draftId(draft), draft.tuning, draft.name);
  for (const [id, prop] of Object.entries(PROP_TYPES)) addAsset(id, prop, prop.name);
  // a saved built-in prop draft whose appearance is not installed yet still names its textures
  for (const [id, prop] of Object.entries(PROP_TYPES)) {
    const draft = builtinPropDraft(id);
    if (draft && !draft.restore) addAsset(id, draft.appearance, prop.name);
  }
  for (const draft of getPropDrafts()) addAsset(draft.id, draft.definition, draft.definition.name);
  for (const { id, definition } of [...getDoorCatalog(), ...getDoorDrafts()]) addAsset(id, definition, definition.name);
  for (const [id, shop] of [...getBundledShops(), ...getSharedShops()]) addAsset(id, shop, shop.name);
  for (const shop of getShopDrafts()) addAsset(shop.id, shop, shop.name);
  for (const library of getDialogueLibraries()) addAsset(library.id, library, library.title);
  for (const { id, twee } of getSharedDialogueSources()) addAsset(id, twee);
  for (const draft of getDialogueDrafts()) addAsset(draft.id, draft.twee, draft.name);
  for (const world of worlds) for (const story of getStorySources(world).sources) addAsset(story.id, story.twee);

  if (sharedConfigured && sharedToken()) {
    const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(15_000)]);
    await Promise.all(worlds.map(async world => {
      try {
        const heads = await readSharedMapHeads(world, { signal: requestSignal, cache: "no-store" });
        for (let offset = 0; offset < heads.length && !requestSignal.aborted; offset += 6) {
          await Promise.all(heads.slice(offset, offset + 6).map(async head => {
            try {
              const rows = await sharedRequest<{ body: MapFile }[]>(
                `/rest/v1/void_maps?select=body&world=eq.${world}&id=eq.${encodeURIComponent(head.id)}&revision=eq.${head.revision}`,
                { signal: requestSignal, cache: "no-store" },
              );
              if (rows[0]) addMap("publishedMap", `${world}/${head.id}`, rows[0].body, head.title);
              else incomplete = true;
            } catch { incomplete = true; }
          }));
        }
      } catch { incomplete = true; }
    }));
    incomplete ||= requestSignal.aborted;
  } else incomplete = true;

  return { hits: findAssetUsage(target.id, sources), incomplete };
}
