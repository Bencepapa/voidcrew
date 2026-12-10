// Which maps a gate or staircase can lead to, and under which id. A link names its
// target by the id that lasts: a shared map's own id (not the one a local copy of
// it may have), else the map's local id. Plain functions, so they can be tested.

import type { SharedMapHead } from "./sharedMapHeads";
import { splitMapTitle, MAP_TITLE_SEPARATOR } from "./mapManagerRows";

export interface LinkTargetLocal {
  id: string;
  // the shared map it is a copy of, if it is one
  originId?: string;
  place: string;
  name: string;
}

export interface LinkTargetOption { id: string; label: string }

export function linkTargetOptions(
  locals: readonly LinkTargetLocal[], heads: readonly SharedMapHead[], selfId: string,
  hidden: ReadonlySet<string> = new Set(),
): LinkTargetOption[] {
  const self = locals.find((l) => l.id === selfId)?.originId ?? selfId;
  const options = new Map<string, string>();
  // (a copy under the lasting id itself first: it is the one the game goes to)
  for (const local of [...locals].sort((a, b) => Number(b.id === (b.originId ?? b.id)) - Number(a.id === (a.originId ?? a.id)))) {
    const id = local.originId ?? local.id;
    if (!options.has(id)) options.set(id, `${local.place} - ${local.name}`);
  }
  for (const head of heads) {
    if (options.has(head.id)) continue;
    const { place, name } = splitMapTitle(head.title);
    options.set(head.id, place ? `${place} - ${name}` : head.title.split(MAP_TITLE_SEPARATOR).join(" - "));
  }
  options.delete(self);
  options.delete(selfId);
  for (const id of hidden) options.delete(id);
  return [...options].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
}

// the ids of the maps a map's gates, stairs and lifts lead to
export function linkedMapIds(map: {
  exits?: readonly { to?: { map: string } }[];
  stairs?: readonly { to?: { map: string } }[];
  lifts?: readonly { to: string }[];
}): string[] {
  return [...new Set([
    ...[...(map.exits ?? []), ...(map.stairs ?? [])].flatMap((link) => link.to?.map ?? []),
    ...(map.lifts ?? []).map((lift) => lift.to),
  ])].sort();
}
