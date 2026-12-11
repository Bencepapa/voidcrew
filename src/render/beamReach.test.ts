import assert from "node:assert/strict";
import { beamRange, createBeamReach, type BeamReachMap } from "./beamReach";

const map: BeamReachMap = { width: 3, height: 1, cells: [["floor", "floor", "floor"]], floorHeights: [[0, 0, 0]], ceilingHeights: [[1, 1, 1]] };
const box = { minX: 1.99, maxX: 2.01, minY: 0.25, maxY: 0.75, minZ: -0.5, maxZ: 0.5 };
const boxes = { width: 3, cells: [undefined, undefined, [box]] };
const ray = createBeamReach(map, boxes, 2, [1, 0, 0]);
assert.equal(ray(0, 1, 0, 5), 1.99);
assert.equal(ray(0, 1, 0, 5, 2), -1);
assert.equal(ray(0, 0.1, 0, 5, 2), 2.5);
const range = beamRange(map, boxes, 2, [0, 0.6, -0.25], [0, 1.4, 0.25], [1, 0, 0], 5, 1.5);
assert.equal(range.cap, 1.99);
assert.equal(range.canBlockNear, false);
const partial = beamRange(map, boxes, 2, [0, 0.1, -0.25], [0, 1.4, 0.25], [1, 0, 0], 5, 2);
assert.equal(partial.cap, 5);
assert.equal(partial.mayBlock(0, 0.1, 0), false);
assert.equal(partial.mayBlock(0, 1, 0), true);
console.log("beamReach ok");
