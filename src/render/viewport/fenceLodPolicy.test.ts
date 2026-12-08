import assert from "node:assert/strict";
import { FENCE_FLAT_NEAR_LOD, fenceFarLevelSpecs } from "./fenceLodPolicy";

const high = fenceFarLevelSpecs(64, 1);
assert.deepEqual(high.map(({ distance }) => distance), [1.8 * 2.2, 3 * 2.2, 4.5 * 2.2]);
assert.deepEqual(high.map(({ planar }) => planar), [false, false, true]);
const low = fenceFarLevelSpecs(16, 1);
const medium = fenceFarLevelSpecs(32, 1);
const ultra = fenceFarLevelSpecs(64, 3);
for (const [index, { distance }] of high.entries()) {
  assert.ok(low[index].distance < medium[index].distance && medium[index].distance < distance);
  assert.ok(Math.abs(ultra[index].distance - distance * 3) < 1e-9);
}
assert.deepEqual(fenceFarLevelSpecs(64, 1, FENCE_FLAT_NEAR_LOD), high.slice(-1));
assert.deepEqual(fenceFarLevelSpecs(64, 0), []);
