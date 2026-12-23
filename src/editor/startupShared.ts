// The map the game opens on (and each it leads to, see linkedSharedMaps.ts) is the repo's copy, unless the shared store has a newer revision of it: then that one,
// under the same id (saves, lifts and story events name maps by it). Offline or slow: the repo's copy.
import type { MapFile } from "../game/mapFormat";
import { bundledMaps } from "../game/sharedBuiltins";
import type { GameMap } from "../game/types";
import { adoptMapFile, hasUnsavedEdits } from "./mapStore";
import { latestMapHead } from "./mapUrlResolution";
import { sharedConfigured, sharedRequest } from "./sharedAuth";
import type { SharedMapHead } from "./sharedMapHeads";
import { newerMapRevision } from "./sharedMapRevisions";
import { forgetSharedOrigin, rememberSharedOrigin } from "./sharedMaps";

const WAIT_MS = 5000;

export async function withNewerShared(map: GameMap): Promise<GameMap> {
  const bundled = bundledMaps[map.world]?.[map.id] ?? 0;
  // (what the editor remembers must be what is open: until the newer one is in, that is the repo's copy)
  forgetSharedOrigin(map.world, map.id);
  if (!sharedConfigured) return map;
  try {
    const init: RequestInit = { cache: "no-store", signal: AbortSignal.timeout(WAIT_MS) };
    const at = `world=eq.${map.world}&id=eq.${encodeURIComponent(map.id)}`;
    const head = latestMapHead(await sharedRequest<SharedMapHead[]>(`/rest/v1/void_map_heads?${at}`, init), map.id);
    if (!head || newerMapRevision(bundled, head.revision) === undefined) return map;
    const rows = await sharedRequest<{ body: MapFile }[]>(`/rest/v1/void_maps?select=body&${at}&revision=eq.${head.revision}`, init);
    // (edited, or gone to, while it was on its way)
    if (!rows.length || hasUnsavedEdits(map.id)) return map;
    const newer = adoptMapFile(map.id, rows[0].body);
    rememberSharedOrigin(map.world, map.id, head);
    return newer;
  } catch (error) {
    console.warn(`[shared] ${map.id}: the repo's copy is opened:`, error);
    return map;
  }
}
