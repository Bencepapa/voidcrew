import { MAPS, START_MAP } from "../game/map";
import type { GameMap } from "../game/types";
import { isWorldId, LOCKED_WORLD, startWorld, type WorldId } from "../game/worlds";
import { latestMapHead, mapUrlTarget } from "./mapUrlResolution";
import { refreshSharedMapHeads } from "./sharedMapHeads";
import { loadSharedMap, sharedOrigin } from "./sharedMaps";
import { withNewerShared } from "./startupShared";

export async function resolveStartupMap(query: URLSearchParams): Promise<GameMap | undefined> {
  const id = query.get("map");
  if (id === null) return withNewerShared(START_MAP);
  if (!id) return undefined;
  const local = Object.hasOwn(MAPS, id) ? MAPS[id] : undefined;
  const requestedWorld = query.get("world");
  const primary = startWorld();
  const worlds: WorldId[] = isWorldId(requestedWorld) || LOCKED_WORLD
    ? [primary]
    : [primary, primary === "fantasy" ? "scifi" : "fantasy"];
  const known = local ? undefined : worlds.map(world => ({ world, origin: sharedOrigin(world, id) }))
    .find(({ origin }) => origin);
  const target = mapUrlTarget(id, local, known?.origin?.id);
  if (target.kind === "local") return withNewerShared(target.map);

  const signal = AbortSignal.timeout(15000);
  for (const world of known ? [known.world] : worlds) {
    const heads = await refreshSharedMapHeads(world, { cache: "no-store", signal });
    const head = latestMapHead(heads, target.id);
    if (head) return loadSharedMap(world, head, { signal });
  }
}

export function updateMapUrl(map: GameMap) {
  const url = new URL(location.href);
  const origin = sharedOrigin(map.world, map.id);
  url.searchParams.set("map", origin?.id ?? map.id);
  url.searchParams.set("world", map.world);
  history.replaceState(null, "", url);
}
