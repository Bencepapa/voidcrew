import { DIR_VECTOR, rightOf } from "./movement";
import type { CellType, Direction, GameMap, Vec2 } from "./types";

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
