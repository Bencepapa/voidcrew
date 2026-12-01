import assert from "node:assert/strict";
import { receiverBoundsInFrustum, receiverCellInSight } from "./receiverVisibility";

const planes = [
  { normal: { x: 1, y: 0, z: 0 }, constant: 1 },
  { normal: { x: -1, y: 0, z: 0 }, constant: 1 },
  { normal: { x: 0, y: 0, z: -1 }, constant: -1 },
];
const bounds = (x: number, z: number) => ({
  min: { x: x - 0.25, y: 0, z: z - 0.25 }, max: { x: x + 0.25, y: 0.01, z: z + 0.25 },
});
assert.equal(receiverBoundsInFrustum(bounds(0, -2), planes), true);
assert.equal(receiverBoundsInFrustum(bounds(1.25, -2), planes), true);
assert.equal(receiverBoundsInFrustum(bounds(1.26, -2), planes), false);
assert.equal(receiverBoundsInFrustum(bounds(0, 2), planes), false);
assert.equal(receiverBoundsInFrustum(bounds(0, -2), [{ normal: { x: 0, y: 1, z: 0 }, constant: -0.5 }]), false);
const sightCells = new Set(["0,0"]);
assert.equal(receiverCellInSight("0,0", sightCells), true);
assert.equal(receiverCellInSight("1,0", sightCells), false);
