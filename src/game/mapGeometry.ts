import { DIR_VECTOR, rightOf } from "./movement";
import type { BridgeSpec, CellType, Direction, DoorSpec, GameMap, LadderSpec, Vec2 } from "./types";

// Every wall panel a window takes, from left to right when facing the wall.
export function windowPanels(map: Pick<GameMap, "windows">): { cell: Vec2; wall: Direction; index: number; width: number }[] {
  return (map.windows ?? []).flatMap(w => {
    const right = DIR_VECTOR[rightOf(w.wall)];
    return Array.from({ length: w.width }, (_, index) => ({
      cell: { x: w.cell.x + right.x * index, y: w.cell.y + right.y * index },
      wall: w.wall, index, width: w.width,
    }));
  });
}

export function cellAt(map: Pick<GameMap, "width" | "height" | "cells">, x: number, y: number): CellType {
  if (y < 0 || y >= map.height || x < 0 || x >= map.width) return "wall";
  return map.cells[y][x];
}

// Floor and ceiling heights of a walkable cell, in wall heights.
export function floorHeight(map: Pick<GameMap, "floorHeights">, x: number, y: number): number {
  return map.floorHeights[y]?.[x] ?? 0;
}

export function ceilingHeight(map: Pick<GameMap, "ceilingHeights">, x: number, y: number): number {
  return map.ceilingHeights[y]?.[x] ?? 1;
}

export type WallFacePart = "riser" | "header";

export function wallFaceSpans(
  map: Pick<GameMap, "width" | "height" | "cells" | "floorHeights" | "ceilingHeights">,
  { x, y }: Vec2,
  side: Direction,
): { bottom: number; top: number; part?: WallFacePart }[] {
  if (cellAt(map, x, y) === "wall") return [];
  const offset = DIR_VECTOR[side];
  const nx = x + offset.x, ny = y + offset.y;
  const floor = floorHeight(map, x, y), ceiling = ceilingHeight(map, x, y);
  if (cellAt(map, nx, ny) === "wall") return [{ bottom: floor, top: ceiling }];
  const farFloor = floorHeight(map, nx, ny), farCeiling = ceilingHeight(map, nx, ny);
  const faces: ReturnType<typeof wallFaceSpans> = [];
  if (farFloor > floor) faces.push({ bottom: floor, top: Math.min(ceiling, farFloor), part: "riser" });
  if (farCeiling < ceiling) faces.push({ bottom: Math.max(floor, farCeiling), top: ceiling, part: "header" });
  return faces;
}

// The storey of the wall panel at a height (in wall heights) on a face: panels are stacked from the face's floor (a
// header's from its ceiling) and belong to the storey their middle is in (see wallPanels, panelLevel).
export function storeyAt(spans: ReturnType<typeof wallFaceSpans>, height: number): number | undefined {
  const span = spans.find((s) => height >= s.bottom - 0.05 && height <= s.top + 0.05);
  if (!span) return undefined;
  const at = Math.min(Math.max(height, span.bottom + 1e-3), span.top - 1e-3);
  const anchor = span.part === "header" ? span.top : span.bottom;
  const low = anchor + Math.floor(at - anchor);
  const bottom = Math.max(span.bottom, low), top = Math.min(span.top, low + 1);
  return Math.floor((bottom + top) / 2 + 1e-6);
}

// Bridge thickness below its walking surface and width across its cell.
export const BRIDGE_THICKNESS = 0.06;
export const BRIDGE_WIDTH = 0.5;

// the door spec of a door cell; unlisted door cells are standard doors
// whose front faces along the passage
export function doorAt(map: GameMap, x: number, y: number): DoorSpec {
  const spec = map.doors?.find((d) => d.cell.x === x && d.cell.y === y);
  if (spec) return spec;
  const northSouth = cellAt(map, x, y - 1) !== "wall" || cellAt(map, x, y + 1) !== "wall";
  return { cell: { x, y }, kind: "standard", facing: northSouth ? "S" : "E" };
}

// The way a door moved into `cell` faces: as it did, if that's still along
// the passage there (so a door turned to face north keeps doing so), else
// along the new passage as an unlisted door would (see doorAt).
export function doorFacingAt(map: GameMap, cell: Vec2, was: Direction): Direction {
  const northSouth = cellAt(map, cell.x, cell.y - 1) !== "wall" || cellAt(map, cell.x, cell.y + 1) !== "wall";
  const wasNorthSouth = was === "N" || was === "S";
  return northSouth === wasNorthSouth ? was : northSouth ? "S" : "E";
}

// how far a door goes from its cell's middle: its frame (0.08 deep) flush
// with the cell's edge, in line with the walls on either side
export const DOOR_EDGE_OFFSET = 0.42;

// Whether a step from one cell to the next goes through a door's plane (a
// door cell's door, wherever in the cell it stands - see DoorSpec.offset):
// a door in the middle or in the near half is gone through stepping into
// its cell, one in the far half stepping out of it. The door cell, or null.
export function doorCrossed(map: GameMap, from: Vec2, to: Vec2): Vec2 | null {
  const m = { x: Math.sign(to.x - from.x), y: Math.sign(to.y - from.y) };
  const along = (cell: Vec2) => {
    const spec = doorAt(map, cell.x, cell.y);
    const v = DIR_VECTOR[spec.facing];
    // where its plane is, along the step (0: the cell's middle)
    return (spec.offset ?? 0) * (v.x * m.x + v.y * m.y);
  };
  if (cellAt(map, to.x, to.y) === "door" && along(to) <= 1e-6) return to;
  if (cellAt(map, from.x, from.y) === "door" && along(from) > 1e-6) return from;
  return null;
}

export function bridgeAt(map: GameMap, x: number, y: number): BridgeSpec | undefined {
  return map.bridges?.find((b) => b.cell.x === x && b.cell.y === y);
}

// the ladder on the edge between two neighboring cells, if there is one
export function ladderBetween(map: GameMap, a: Vec2, b: Vec2): LadderSpec | undefined {
  return map.ladders?.find((l) => {
    const v = DIR_VECTOR[l.wall];
    const top = { x: l.cell.x + v.x, y: l.cell.y + v.y };
    const at = (p: Vec2, q: Vec2) => p.x === q.x && p.y === q.y;
    return (at(l.cell, a) && at(top, b)) || (at(l.cell, b) && at(top, a));
  });
}
