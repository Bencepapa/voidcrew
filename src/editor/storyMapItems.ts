import { ACTOR_TYPES, isFriendlySpec } from "../game/actors";
import { LOOT_TABLES } from "../game/items";
import { MAPS } from "../game/map";
import { PROP_TYPES } from "../game/props";
import type { WorldId } from "../game/worlds";

/** Loose placements and possible container/enemy drops on the bundled and locally opened maps. */
export function storyMapItems(world: WorldId): ReadonlySet<string> {
  const items = new Set<string>();
  const addLoot = (table?: string) => {
    if (!table) return;
    for (const entry of LOOT_TABLES[table]?.entries ?? []) if (entry.weight > 0 && entry.count[1] > 0) items.add(entry.item);
  };
  for (const map of Object.values(MAPS)) if (map.world === world) {
    for (const item of map.items ?? []) items.add(item.item);
    for (const prop of map.props ?? []) {
      if (prop.loot) for (const entry of prop.loot) { if (entry.count > 0) items.add(entry.item); }
      else addLoot(PROP_TYPES[prop.prop]?.container);
    }
    for (const actor of map.actors ?? []) if (!isFriendlySpec(actor)) addLoot(ACTOR_TYPES[actor.actor]?.loot);
  }
  return items;
}
