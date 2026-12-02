import assert from "node:assert/strict";
import { averageReliefBorder, readReliefZero, reliefZeroHeight } from "./reliefCalibration";

assert.equal(readReliefZero(undefined), undefined);
assert.equal(readReliefZero(Infinity), undefined);
assert.equal(readReliefZero(-0.2), 0);
assert.equal(readReliefZero(1.2), 1);
assert.equal(reliefZeroHeight(undefined, 0.4), 0.4);
assert.equal(reliefZeroHeight(0, 0.4), 0);
assert.equal(reliefZeroHeight(1, 0.4), 1);
assert.equal(reliefZeroHeight(0.5, 0.2, 0.25, 0.75), 0.5);
assert.equal(reliefZeroHeight(0.125, 0.2, 0.25, 0.75), 0);
assert.equal(reliefZeroHeight(0.875, 0.2, 0.25, 0.75), 1);

const grid = { width: 3, height: 2, data: Float32Array.of(0, 1, 0.5, 0.25, 1, 0.75) };
assert.equal(averageReliefBorder(grid), 0.375);
assert.equal(averageReliefBorder({ ...grid, solid: Uint8Array.of(0, 1, 1, 1, 1, 1) }), 0.5);
assert.equal(averageReliefBorder({ ...grid, solid: Uint8Array.of(0, 1, 0, 0, 1, 0) }), undefined);
assert.equal(averageReliefBorder({ width: 1, height: 2, data: Float32Array.of(0.25, 0.75) }), 0.5);
