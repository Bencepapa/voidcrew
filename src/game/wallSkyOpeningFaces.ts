import { cellAt, wallFaceSpans } from "./mapGeometry";
import type { Direction, GameMap, Vec2 } from "./types";

export type OpeningMap = Pick<GameMap, "width" | "height" | "cells" | "floorHeights" | "ceilingHeights"
  | "faceTextureAt" | "faceLevels" | "wallTextureAt" | "textures">;

const SIDES = ["N", "E", "S", "W"] as const;

export function wallSkyOpeningFaces(map: OpeningMap, isOpening: (id: string) => boolean): { cell: Vec2; side: Direction }[] {
  const openingLevels = new Map<string, number[]>();
  for (const { x, y, face, level, texture } of map.faceLevels ?? []) {
    if (!isOpening(texture)) continue;
    const key = `${x},${y},${face}`;
    const levels = openingLevels.get(key) ?? [];
    levels.push(level);
    openingLevels.set(key, levels);
  }
  const openings: { cell: Vec2; side: Direction }[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (cellAt(map, x, y) === "wall") continue;
      const cell = { x, y };
      for (const side of SIDES) {
        const base = map.faceTextureAt?.(x, y, side) ?? map.wallTextureAt?.(x, y) ?? map.textures?.wall;
        const levels = openingLevels.get(`${x},${y},${side}`);
        if (!levels && (!base || !isOpening(base))) continue;
        const spans = wallFaceSpans(map, cell, side);
        if (spans.some(span => span.part !== "riser" &&
          ((base && isOpening(base)) || levels?.some(level => level < span.top && level + 1 > span.bottom)))) {
          openings.push({ cell, side });
        }
      }
    }
  }
  return openings;
}
