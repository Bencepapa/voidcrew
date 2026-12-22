// The level of a saved game on its map as it is now: the map may have been edited since. Pure.
import type { ActorState } from "../actors";
import { movedIndices } from "../entityUids";
import type { OperableState } from "../operables";
import type { GameMap } from "../types";
import { actorsKeyOf, type RunSave } from "./saveFormat";

type Played = Pick<GameMap, "actors" | "items" | "creatures" | "cells">;

/** The saved NPCs, where the map has them now; the ones added since are as they start (`defaults`). */
export function restoredActors(run: RunSave, map: Played, defaults: readonly ActorState[], known: (type: string) => boolean): { actors: ActorState[]; arrivals: [number, number][] } {
  if (run.actorsKey === actorsKeyOf(map)) return { actors: run.actors.filter(({ type }) => known(type)), arrivals: run.arrivals };
  if (!run.uids) return { actors: [...defaults], arrivals: [] };
  const now = (map.actors ?? []).map(({ uid }) => uid);
  const moved = <T>(values: Record<string, T>) => movedIndices(values, run.uids!.actors, now);
  const saved = moved(Object.fromEntries(run.actors.map(actor => [actor.id, actor])));
  const next = new Map(defaults.map(actor => [actor.id, actor]));
  for (const [index, actor] of Object.entries(saved)) {
    const id = Number(index);
    const spec = map.actors![id];
    // (another NPC type put in its place, or a wall where it stood: it starts anew)
    if (spec.actor !== actor.type || map.cells[actor.cell.y]?.[actor.cell.x] === undefined || map.cells[actor.cell.y][actor.cell.x] === "wall") continue;
    // (its route is the map's)
    const patrol = next.get(id)?.patrol ?? spec.patrol;
    next.set(id, { ...actor, id, patrol, target: Math.min(actor.target, Math.max(0, patrol.length - 1)), from: actor.cell, fromY: actor.y });
  }
  return { actors: [...next.values()], arrivals: Object.entries(moved(Object.fromEntries(run.arrivals))).map(([id, due]) => [Number(id), due]) };
}

/** The saved switches, with the NPCs and items they brought in found again. */
export function restoredOperables({ operables, uids }: RunSave, map: Played): OperableState {
  if (!uids) return operables;
  return {
    ...operables,
    spawned: movedIndices(operables.spawned, uids.actors, (map.actors ?? []).map(({ uid }) => uid)),
    revealed: movedIndices(operables.revealed, uids.items, (map.items ?? []).map(({ uid }) => uid)),
  };
}
