import assert from "node:assert/strict";
import { waypointCells } from "./waypointCells";

const map = { floorHeights: [[0, -1, 0.5]] };
assert.deepEqual(waypointCells(map, []), []);
assert.deepEqual(waypointCells(map, [
  { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 0 },
]), [
  { x: 0, y: 0, height: 0, numbers: [1] },
  { x: 1, y: 0, height: -1, numbers: [2, 4] },
  { x: 2, y: 0, height: 0.5, numbers: [3] },
]);
