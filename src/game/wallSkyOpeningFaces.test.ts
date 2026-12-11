import { strict as assert } from "node:assert";
import type { CellType } from "./types";
import { wallSkyOpeningFaces } from "./wallSkyOpeningFaces";

const map = {
  width: 2, height: 1, cells: [["floor", "floor"]] as CellType[][],
  floorHeights: [[0, 0]], ceilingHeights: [[1, 1]],
  faceLevels: [
    { x: 0, y: 0, face: "N" as const, level: 0, texture: "opening" },
    { x: 0, y: 0, face: "E" as const, level: 0, texture: "opening" },
    { x: 1, y: 0, face: "N" as const, level: 1, texture: "opening" },
  ],
  faceTextureAt: (x: number, _y: number, side: string) => x === 1 && side === "S" ? "opening" : undefined,
};
assert.deepEqual(wallSkyOpeningFaces(map, id => id === "opening"), [
  { cell: { x: 0, y: 0 }, side: "N" },
  { cell: { x: 1, y: 0 }, side: "S" },
]);
