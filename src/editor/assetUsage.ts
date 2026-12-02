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

const worlds = ["fantasy", "scifi"] as const;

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
  for (const [id, prop] of Object.entries(PROP_TYPES)) addAsset(id, prop, prop.name);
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
