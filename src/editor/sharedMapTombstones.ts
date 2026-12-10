import type { MapFile } from "../game/mapFormat";
import type { WorldId } from "../game/worlds";
import { t } from "../i18n";
import { appendBuiltinMapTombstone, appendMapDeletion, isMissingMapTombstoneView, readMapTombstones } from "./mapTombstoneStore";
import { SharedHttpError, sharedConfigured, sharedRequest, sharedToken } from "./sharedAuth";
import { readSharedCache, writeSharedCache } from "./sharedCache";
import type { SharedMapHead } from "./sharedMapHeads";

const CACHE = "map-tombstones";

export const cachedMapTombstones = (world: WorldId): SharedMapHead[] =>
  sharedConfigured ? readSharedCache<SharedMapHead[]>(CACHE, world) ?? [] : [];

export function cacheMapTombstones(world: WorldId, rows: SharedMapHead[]) {
  writeSharedCache(CACHE, world, rows);
}

// The old schema has no tombstone view. Keep the manager usable until it is applied.
export async function refreshMapTombstones(world: WorldId, init?: RequestInit): Promise<SharedMapHead[] | undefined> {
  if (!sharedConfigured) return;
  try {
    const rows = await readMapTombstones(sharedRequest, world, init);
    if (!init?.signal?.aborted) cacheMapTombstones(world, rows);
    return rows;
  } catch (error) {
    if (error instanceof SharedHttpError && isMissingMapTombstoneView(error.code)) return;
    throw error;
  }
}

export async function changeSharedMapDeletion(world: WorldId, from: SharedMapHead, deleted: boolean): Promise<SharedMapHead> {
  if (!sharedToken()) throw new Error(t("mapManager.deleteSignIn"));
  const next = await appendMapDeletion(sharedRequest, world, from, deleted);
  if (!next) throw new Error(t("editorShell.shared.mapVersionUnavailable"));
  return next;
}

export async function tombstoneBuiltinMap(world: WorldId, id: string, base: number, body: MapFile): Promise<SharedMapHead> {
  if (!sharedToken()) throw new Error(t("mapManager.deleteSignIn"));
  const head = await appendBuiltinMapTombstone(sharedRequest, world, id, base, body);
  if (!head) throw new SharedHttpError(t("mapManager.deletionConflict"), 409);
  return head;
}
