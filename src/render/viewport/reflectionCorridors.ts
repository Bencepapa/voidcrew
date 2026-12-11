import { wallSkyOpeningFaces, type OpeningMap } from "../../game/wallSkyOpeningFaces";
import { textureTuning } from "../textureTuning";
import type { GameMap } from "../../game/types";

const MAX_SEGMENT_CELLS = 5;
type CellCheck = (x: number, z: number) => boolean;

export function reflectionCorridors(map: OpeningMap & Pick<GameMap, "bridges">, open: CellCheck, wide: CellCheck) {
  const key = (x: number, z: number) => z * map.width + x;
  const windows = new Set(wallSkyOpeningFaces(map, id => textureTuning(id)?.skyBehind === true).filter(({ cell }) => open(cell.x, cell.y)).map(({ cell }) => key(cell.x, cell.y)));
  const bridges = new Map((map.bridges ?? []).map(bridge => [key(bridge.cell.x, bridge.cell.y), bridge]));
  const groups = new Map<number, number>();

  function axis(x: number, z: number) {
    const bridge = bridges.get(key(x, z));
    if (bridge) return bridge.axis;
    // Keep the main run intact at a junction. At a bend, use a fixed tie-break.
    const ew = Number(open(x - 1, z)) + Number(open(x + 1, z));
    const ns = Number(open(x, z - 1)) + Number(open(x, z + 1));
    return ew >= ns ? "EW" : "NS";
  }

  function segment(x: number, z: number): number {
    const start = key(x, z);
    const cached = groups.get(start);
    if (cached !== undefined) return cached;
    const direction = axis(x, z);
    const dx = Number(direction === "EW"), dz = 1 - dx;
    const feature = windows.has(start) || bridges.has(start);
    const joins = (cx: number, cz: number) => {
      if (!open(cx, cz) || wide(cx, cz) || axis(cx, cz) !== direction) return false;
      const cell = key(cx, cz);
      return (windows.has(cell) || bridges.has(cell)) === feature;
    };
    while (joins(x - dx, z - dz)) { x -= dx; z -= dz; }
    const run: number[] = [];
    do {
      run.push(key(x, z));
      x += dx;
      z += dz;
    } while (joins(x, z));
    const parts = Math.ceil(run.length / MAX_SEGMENT_CELLS);
    // Balance the partition so a long run does not leave a one-cell tail.
    for (let i = 0; i < run.length; i++) {
      const first = Math.ceil(Math.floor(i * parts / run.length) * run.length / parts);
      groups.set(run[i], run[first]);
    }
    return groups.get(start)!;
  }

  return { segment, windows, bridges };
}
