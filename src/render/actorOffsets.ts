// Per-frame placement fixes for actor sprite sheets, made in the actor
// editor (?editor=actors) and saved to src/actors/<sheet>.json: each sheet
// cell's shift in sheet pixels, right and down, so the figure stands steady
// through its walk cycle and turns.

import type { ActorType } from "../game/actors";

export interface ActorOffsets {
  // a sheet cell's size in pixels
  cell: [number, number];
  // [dx, dy] per cell, row by row
  offsets: [number, number][];
  // its normal map's strength (unset: 1)
  normal?: number;
}

const files = import.meta.glob<ActorOffsets>("../actors/*.json", { eager: true, import: "default" });
const shared = new Map<string, ActorOffsets>();
const perType = new WeakMap<ActorType, ActorOffsets>();
export const setActorTypeOffsets = (type: ActorType, offsets: ActorOffsets) => perType.set(type, offsets);
export const actorTypeOffsets = (type: ActorType) => perType.get(type) ?? actorOffsets(type.sheet);

export function setSharedActorOffsets(sheet: string, offsets: ActorOffsets) {
  shared.set(sheet, offsets);
}

export function actorOffsets(sheet: string): ActorOffsets | undefined {
  return shared.get(sheet) ?? files[`../actors/${sheet}.json`];
}
