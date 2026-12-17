import { floorHeight } from "../../game/mapGeometry";
import type { GameMap, Vec2 } from "../../game/types";

interface WaypointCell extends Vec2 {
  height: number;
  numbers: number[];
}

export function waypointCells(map: Pick<GameMap, "floorHeights">, patrol: readonly Vec2[]): WaypointCell[] {
  const cells = new Map<string, WaypointCell>();
  patrol.forEach(({ x, y }, index) => {
    const key = `${x},${y}`;
    const existing = cells.get(key);
    if (existing) existing.numbers.push(index + 1);
    else cells.set(key, { x, y, height: floorHeight(map, x, y), numbers: [index + 1] });
  });
  return [...cells.values()];
}
