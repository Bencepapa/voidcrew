// Who stands where in a cell (Eye of the Beholder style): a cell holds at most two NPCs on the ground and,
// independently, two flying ones up in the air (ActorType.elevation). Alone, one stands in the cell's middle;
// two stand side by side, the cell split into a left and a right half across the way they face (two mummies in a
// one-wide corridor both reach the party's front). A wide one (ActorType.wide: an ogre) - and a stationary fixture,
// or a friendly townsperson - fills its layer of the cell alone.
// The harmless ones (ActorType.passive) and the ceiling's (hung fixtures, crawlers) take no slot: they slip past
// anyone and anyone past them, as before. Nor does a creature resting on a perch (ActorState.rest).
import { DIR_VECTOR, leftOf } from "./movement";
import type { ActorState, ActorType } from "./actors";
import type { Vec2 } from "./types";

export type SlotLayer = "ground" | "air";
// how many NPCs of one size fit a layer of a cell
export const LAYER_CAPACITY = 2;
// how far from the cell's middle (cells) each of two stands
export const SLOT_OFFSET = 0.22;

export type SlotOccupant = Pick<ActorState,
  "id" | "type" | "cell" | "from" | "y" | "fromY" | "moveStart" | "moveMs" | "facing" | "diedAt" | "friendly" | "playingDead" | "inVentUntil" | "rest">;
export type SlotType = Pick<ActorType, "elevation" | "wide" | "passive" | "ambient" | "ceiling" | "crawler" | "stationary">;
export type TypeOf = (name: string) => SlotType | undefined;

// the layer an NPC of a type takes a slot in, or null: it takes none
export function slotLayer(type: SlotType | undefined): SlotLayer | null {
  if (!type || type.passive || type.ceiling || type.crawler) return null;
  return (type.elevation ?? 0) > 0 ? "air" : "ground";
}

// how many of its layer's slots it takes
export const slotSize = (type: SlotType | undefined, friendly?: boolean): number =>
  type?.wide || type?.stationary || friendly ? LAYER_CAPACITY : 1;

const same = (a: Vec2, b: Vec2) => a.x === b.x && a.y === b.y;
const moving = (o: SlotOccupant, now: number) => now - o.moveStart < o.moveMs;
// (a creature perched on a perch - see perchedCreatures.ts - takes no slot: it is up on its perch)
const alive = (o: SlotOccupant) => o.diedAt === null && !o.playingDead && !o.inVentUntil && o.rest?.mode !== "perched";

// The slots of a layer taken in a cell (by those standing there, or walking in or out of it) - at the surface
// of height `y` if given (under a bridge is room for more) - leaving out `except` (an actor's id).
export function layerLoad(actors: readonly SlotOccupant[], typeOf: TypeOf, cell: Vec2, layer: SlotLayer, now: number, except?: number, y?: number): number {
  const level = (h: number) => y === undefined || Math.abs(h - y) < 1e-6;
  let load = 0;
  for (const o of actors) {
    if (o.id === except || !alive(o)) continue;
    const type = typeOf(o.type);
    if (slotLayer(type) !== layer) continue;
    if ((same(o.cell, cell) && level(o.y)) || (moving(o, now) && same(o.from, cell) && level(o.fromY))) load += slotSize(type, o.friendly);
  }
  return load;
}

// Whether `mover` may step into (and stop in) a cell: its layer there has room for it. One that takes no slot
// always may.
export function canOccupy(actors: readonly SlotOccupant[], typeOf: TypeOf, mover: SlotOccupant, cell: Vec2, now: number, y?: number): boolean {
  const type = typeOf(mover.type);
  const layer = slotLayer(type);
  if (!layer) return true;
  return layerLoad(actors, typeOf, cell, layer, now, mover.id, y) + slotSize(type, mover.friendly) <= LAYER_CAPACITY;
}

// Where each living NPC with a slot stands in the cell it's in (or walking into): its offset from the cell's
// middle (cells; x east, y south). One alone: the middle. Two: across the way the one there first faces - the
// newcomer on the side it comes from, so nobody walks through the other. (More - only ever a spawn on top of
// others - spread along the same line.)
export function slotOffsets(actors: readonly SlotOccupant[], typeOf: TypeOf, now: number): Map<number, Vec2> {
  const groups = new Map<string, SlotOccupant[]>();
  for (const o of actors) {
    if (!alive(o)) continue;
    const layer = slotLayer(typeOf(o.type));
    if (!layer) continue;
    const key = `${o.cell.x},${o.cell.y},${o.y},${layer}`;
    const group = groups.get(key);
    if (group) group.push(o); else groups.set(key, [o]);
  }
  const out = new Map<number, Vec2>();
  for (const group of groups.values()) {
    if (group.length === 1) {
      out.set(group[0].id, { x: 0, y: 0 });
      continue;
    }
    // (the first there: the one longest settled)
    const first = [...group].sort((p, q) => Number(moving(p, now)) - Number(moving(q, now)) || p.moveStart - q.moveStart || p.id - q.id)[0];
    const left = DIR_VECTOR[leftOf(first.facing)];
    // how far to the left each comes from (0: it's standing there)
    const side = (o: SlotOccupant) => (o.from.x - o.cell.x) * left.x + (o.from.y - o.cell.y) * left.y;
    const order = [...group].sort((p, q) => side(q) - side(p) || p.id - q.id);
    order.forEach((o, index) => {
      const k = SLOT_OFFSET * (1 - (2 * index) / (order.length - 1));
      out.set(o.id, { x: left.x * k + 0, y: left.y * k + 0 });
    });
  }
  return out;
}
