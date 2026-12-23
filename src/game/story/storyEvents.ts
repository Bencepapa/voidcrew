// Pure helpers for the game events the story engine listens to: crew HP transitions and the zone the party stands in.
import type { AcousticZone } from "../acousticZones";
import type { GameMap, Vec2 } from "../types";

export interface CrewHp { id: string; hp: number; maxHp: number }

/**
 * The transitions between two crew snapshots: `downed` went from standing to 0 HP,
 * `low` crossed below `lowFraction` of its maximum (still standing). A member new to `next` is not a transition.
 */
export function crewTransitions(prev: readonly CrewHp[], next: readonly CrewHp[], lowFraction = 0.25): { downed: string[]; low: string[] } {
  const before = new Map(prev.map((c) => [c.id, c]));
  const downed: string[] = [];
  const low: string[] = [];
  for (const c of next) {
    const was = before.get(c.id);
    if (!was) continue;
    if (was.hp > 0 && c.hp <= 0) downed.push(c.id);
    const max = c.maxHp;
    if (max > 0 && c.hp > 0 && c.hp / max < lowFraction && was.hp / Math.max(1, was.maxHp) >= lowFraction) low.push(c.id);
  }
  return { downed, low };
}

type StoryLocation = { map: string; zone?: string; cell: string; steps: number };

export function storyLocationEvents(
  previous: StoryLocation | undefined, map: Pick<GameMap, "id" | "acoustics">, cell: Vec2,
) {
  const { id, acoustics } = map;
  const zone = storyZoneAt(acoustics, cell.x, cell.y);
  const changedMap = previous?.map !== id;
  const at = `${cell.x},${cell.y}`;
  const stepped = !changedMap && previous.cell !== at;
  const steps = changedMap ? 0 : previous.steps + (stepped ? 1 : 0);
  return {
    location: { map: id, zone, cell: at, steps },
    stepsTaken: stepped ? steps : undefined,
    cellEntered: stepped ? `${id}:${at}` : undefined,
    mapEntered: changedMap ? id : undefined,
    areaEntered: zone && (changedMap || previous.zone !== zone) ? `${id}:${zone}` : undefined,
  };
}

/** The name of the (named) zone whose cells hold x,y; undefined outside every zone or for unnamed zones. */
export function storyZoneAt(zones: readonly Pick<AcousticZone, "name" | "cells">[] | undefined, x: number, y: number): string | undefined {
  for (let i = (zones ?? []).length - 1; i >= 0; i--) {
    const zone = zones![i];
    if (!zone.name) continue;
    for (const [row, x0, x1] of zone.cells) {
      if (row === y && x >= x0 && x <= x1) return zone.name;
    }
  }
  return undefined;
}
