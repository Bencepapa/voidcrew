import type { OperableModel, PropType } from "./props";
import type { PropAnchor, PropSpec } from "./types";

// Where a prop stands in its cell (see props.ts propPlacement): kept free of props.ts's build-time imports, so
// pure modules and their tests can place props.

// the models that lie on the floor, filling their cell (the party walks over them)
export const FLOOR_OPERABLES: readonly OperableModel[] = ["plate", "trapcell"];
export const isFloorOperable = (type: PropType | undefined) => type?.kind === "operable" && FLOOR_OPERABLES.includes(type.model);

// the corner a chamfer cuts (any other anchor: the nearest corner)
const CHAMFER_CORNER: Record<PropAnchor, "NE" | "NW" | "SE" | "SW"> = {
  NE: "NE",
  NW: "NW",
  SE: "SE",
  SW: "SW",
  N: "NE",
  E: "SE",
  S: "SW",
  W: "NW",
  center: "NE",
};
// its turn: facing the cell's center (0: facing south, clockwise)
const CHAMFER_YAW = { NE: 45, SE: 135, SW: 225, NW: 315 };

// kept free between a prop and the walls it's pushed against (its relief
// sticks out a little past its footprint)
const WALL_GAP = 0.04;

const ANCHOR_VECTOR: Record<PropAnchor, [number, number]> = {
  center: [0, 0],
  N: [0, -1],
  S: [0, 1],
  E: [1, 0],
  W: [-1, 0],
  NE: [1, -1],
  NW: [-1, -1],
  SE: [1, 1],
  SW: [-1, 1],
};

export interface PropPlacement {
  // center of its footprint, world grid units
  x: number;
  z: number;
  // yaw in radians (clockwise seen from above, like the spec's degrees)
  yaw: number;
  // half extents of the axis-aligned box around its turned footprint
  reachX: number;
  reachZ: number;
  type: PropType;
}

// the turn (degrees) that makes a wall prop face away from the wall it's
// pushed against (its front is +z, south, unturned)
const WALL_FACING: Partial<Record<PropAnchor, number>> = { N: 0, NE: 0, NW: 0, S: 180, SE: 180, SW: 180, E: 90, W: 270 };

export function placeProp(spec: PropSpec, type: PropType): PropPlacement {
  // a fence piece's model is laid out round its cell's middle (see fences.ts): it is put there whatever its anchor
  if (type.kind === "fence") return { x: spec.cell.x, z: spec.cell.y, yaw: 0, reachX: 0.5, reachZ: 0.5, type };
  // a floor plate or trap cell lies in the middle of its cell, whatever anchor it was put at
  if (isFloorOperable(type)) return { x: spec.cell.x, z: spec.cell.y, yaw: ((spec.rotation ?? 0) * Math.PI) / 180, reachX: type.size[0] / 2, reachZ: type.size[2] / 2, type };
  if (type.kind === "chamfer") {
    // its middle halfway along the cut, flush with the walls it meets
    // (nudged and turned from there as any prop)
    const corner = CHAMFER_CORNER[spec.at];
    const [ax, az] = ANCHOR_VECTOR[corner];
    const reach = type.cut / 2;
    const [ox, oz] = spec.offset ?? [0, 0];
    const yaw = ((CHAMFER_YAW[corner] + (spec.rotation ?? 0)) * Math.PI) / 180;
    const half = (Math.abs(Math.cos(yaw)) + Math.abs(Math.sin(yaw))) * (type.size[0] / 2);
    return {
      x: spec.cell.x + ax * (0.5 - reach) + ox,
      z: spec.cell.y + az * (0.5 - reach) + oz,
      yaw,
      reachX: Math.min(half, reach * 2),
      reachZ: Math.min(half, reach * 2),
      type,
    };
  }
  const base = type.wall ? (WALL_FACING[spec.at] ?? 0) : 0;
  const yaw = ((base + (spec.rotation ?? 0)) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(yaw));
  const sin = Math.abs(Math.sin(yaw));
  const scale = spec.scale ?? 1;
  const [length, , depth] = type.size;
  const reachX = (scale * (cos * length + sin * depth)) / 2;
  const reachZ = (scale * (sin * length + cos * depth)) / 2;
  const [ax, az] = ANCHOR_VECTOR[spec.at];
  const [ox, oz] = spec.offset ?? [0, 0];
  return {
    x: spec.cell.x + ax * Math.max(0, 0.5 - reachX - WALL_GAP) + ox,
    z: spec.cell.y + az * Math.max(0, 0.5 - reachZ - WALL_GAP) + oz,
    yaw,
    reachX,
    reachZ,
    type,
  };
}
