import { MAPS } from "../game/map";
import { bundledMaps } from "../game/sharedBuiltins";
import type { WorldId } from "../game/worlds";
import type { LocalMapRow } from "./mapManagerRows";
import { hasUnsavedEdits, isBundledMap, mapIds } from "./mapStore";
import { loadedSharedOrigin } from "./sharedMaps";

/** The world's maps this page holds, for the map lists. */
export const localMapRows = (world: WorldId): LocalMapRow[] => mapIds(world).map(id => {
  const local = MAPS[id];
  const origin = loadedSharedOrigin(world, id);
  return { id, place: local.hasPlace ? local.place : "", name: local.name, bundled: isBundledMap(id),
    origin, revision: origin?.revision ?? bundledMaps[world]?.[id] ?? 0, dirty: hasUnsavedEdits(id) };
});
