// A gate or staircase may lead to a published map that is not in the repo: this
// fetches the ones the open map's links name and takes them in under their own id,
// so the editor can show their arrivals and the game can go there.

import { useEffect, useState } from "react";
import { MAPS } from "../game/map";
import type { GameMap } from "../game/types";
import { registerMapWorld, type WorldId } from "../game/worlds";
import { linkedMapIds } from "./linkTargets";
import { loadOnce } from "./loadGate";
import { latestMapHead } from "./mapUrlResolution";
import { adoptMapFile, hasUnsavedEdits, isBundledMap } from "./mapStore";
import { withNewerShared } from "./startupShared";
import { sharedConfigured } from "./sharedAuth";
import { applyCachedSharedMapHeads, refreshSharedMapHeads, sharedMapHeads } from "./sharedMapHeads";
import { readSharedMapFile, rememberSharedOrigin } from "./sharedMaps";

const pending = new Map<string, Promise<boolean>>();

async function fetchMap(world: WorldId, id: string): Promise<boolean> {
  const init: RequestInit = { cache: "no-store", signal: AbortSignal.timeout(10_000) };
  applyCachedSharedMapHeads(world);
  if (!latestMapHead(sharedMapHeads(world), id)) await loadOnce("heads", world, () => refreshSharedMapHeads(world, init));
  const head = latestMapHead(sharedMapHeads(world), id);
  if (!head) return false;
  const file = await readSharedMapFile(world, head, init);
  if (Object.hasOwn(MAPS, id)) return true; // (opened meanwhile)
  registerMapWorld(id, world);
  adoptMapFile(id, file);
  rememberSharedOrigin(world, id, head);
  return true;
}

export function ensureSharedMap(world: WorldId, id: string): Promise<boolean> {
  if (!sharedConfigured) return Promise.resolve(false);
  let running = pending.get(id);
  if (!running) {
    running = fetchMap(world, id)
      .catch((error) => { console.warn(`[shared] linked map ${id}:`, error); return false; })
      .finally(() => pending.delete(id));
    pending.set(id, running);
  }
  return running;
}

const renewed = new Set<string>();
/** The repo's maps this one leads to: a newer revision in the shared store is taken in before the party gets there. Asked
 *  once for each map; not for one that is open or has unsaved edits (`keep`). */
export async function renewLinkedMaps(map: GameMap, keep: (id: string) => boolean, renew: (map: GameMap) => Promise<unknown> = withNewerShared) {
  const ids = linkedMapIds(map).filter(id => id !== map.id && Object.hasOwn(MAPS, id) && isBundledMap(id) && !renewed.has(id) && !keep(id));
  await Promise.all(ids.map(id => { renewed.add(id); return renew(MAPS[id]); }));
}

// re-renders the caller once a linked map has arrived
export function useLinkedSharedMaps(map: GameMap) {
  const [, setArrived] = useState(0);
  const wanted = linkedMapIds(map).filter((id) => !Object.hasOwn(MAPS, id)).join("\n");
  useEffect(() => {
    if (!wanted || !sharedConfigured) return;
    for (const id of wanted.split("\n")) {
      void ensureSharedMap(map.world, id).then((found) => { if (found) setArrived((n) => n + 1); });
    }
  }, [wanted, map.world]);
  useEffect(() => { if (sharedConfigured) void renewLinkedMaps(map, hasUnsavedEdits); }, [map.id]);
}
