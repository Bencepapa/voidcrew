import type { ActorState } from "./actors";
import type { GameMap } from "./types";

// Variant filtering changes actor IDs because they are indices into the displayed map.
export function carryEditorActors(
  previous: GameMap,
  current: GameMap,
  actors: readonly ActorState[],
  defaults: readonly ActorState[],
  arrivals: ReadonlyMap<number, number>,
  entering: boolean,
): { actors: ActorState[]; arrivals: Map<number, number> } {
  const indices = new Map(current.actors?.map((spec, index) => [spec, index]));
  const remap = (id: number) => {
    const spec = previous.actors?.[id];
    return spec && indices.get(spec);
  };
  const next = new Map(defaults.map(actor => [actor.id, actor]));
  for (const actor of actors) {
    if (actor.spawnOf !== undefined) {
      const spawnOf = remap(actor.spawnOf);
      if (spawnOf !== undefined) next.set(actor.id, { ...actor, spawnOf });
      continue;
    }
    const id = remap(actor.id);
    if (id === undefined || actor.ghost || (!entering && !next.has(id) && !current.actors?.[id]?.dormant)) continue;
    next.set(id, { ...actor, id });
  }

  const nextArrivals = new Map<number, number>();
  for (const [id, due] of arrivals) {
    const index = remap(id);
    if (index !== undefined) nextArrivals.set(index, due);
  }
  return { actors: [...next.values()], arrivals: nextArrivals };
}
