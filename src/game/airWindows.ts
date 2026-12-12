import { AIR_DIRECTIONS, type Breach } from "./airRooms";
import type { GlassFinish } from "./glassFinish";
import { cellAt, ceilingHeight, floorHeight, storeyAt } from "./mapGeometry";
import { DIR_VECTOR } from "./movement";
import type { GameMap } from "./types";

export type AirWindow = Breach & { finish: GlassFinish };
type Tuning = { skyBehind?: boolean; glass?: GlassFinish };

// A glass panel backs a hole in the hull. A header or riser between walkable
// cells cannot vent to space, even if it uses an opening texture.
export function airWindows(map: GameMap, tuning: (id: string) => Tuning | undefined): AirWindow[] {
  const windows: AirWindow[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (cellAt(map, x, y) === "wall") continue;
      const bottom = floorHeight(map, x, y), top = ceilingHeight(map, x, y);
      for (const side of AIR_DIRECTIONS) {
        const offset = DIR_VECTOR[side];
        if (cellAt(map, x + offset.x, y + offset.y) !== "wall") continue;
        const base = map.faceTextureAt?.(x, y, side) ?? map.wallTextureAt?.(x, y) ?? map.textures?.wall;
        for (let low = bottom; low < top - 1e-6; low++) {
          const area = Math.min(1, top - low);
          const height = low + area / 2;
          const level = storeyAt([{ bottom, top }], height);
          const id = (level === undefined ? undefined : map.faceLevelTextureAt?.(x, y, side, level)) ?? base;
          const spec = id ? tuning(id) : undefined;
          if (spec?.skyBehind && spec.glass && spec.glass !== "none") {
            windows.push({ cell: { x, y }, side, area, height, finish: spec.glass });
          }
        }
      }
    }
  }
  return windows;
}
