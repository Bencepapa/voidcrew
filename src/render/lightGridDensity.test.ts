// Run: npx tsx src/render/lightGridDensity.test.ts
import assert from "node:assert/strict";
import { gridPerCell, samplesPerHeight } from "./lightGridDensity";

// up to 12 samples a cell: as asked, whatever the map
assert.equal(gridPerCell(12, 128, 128, 3), 12);
// a small room takes the finest; a big map gives way, never below 12
assert.equal(gridPerCell(32, 8, 8, 1), 32);
assert.equal(gridPerCell(32, 32, 32, 1), 21);
assert.equal(gridPerCell(32, 100, 100, 2), 12);
assert.equal(gridPerCell(99, 4, 4, 1), 32);
assert.deepEqual([samplesPerHeight(3), samplesPerHeight(12), samplesPerHeight(32)], [4, 12, 16]);
console.log("lightGridDensity ok");
