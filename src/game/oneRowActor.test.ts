import assert from "node:assert/strict";
import { oneRowDeathFrame, oneRowFrame, oneRowPreset, validOneRowActor } from "./oneRowActor";

const preset = oneRowPreset(8);
assert(validOneRowActor(preset, 8));
assert(!validOneRowActor(preset, 4));
assert(validOneRowActor(oneRowPreset(4), 4));
assert.deepEqual(oneRowFrame(preset, 0, "walk", 0.9), { col: 0, mirror: false });
assert.deepEqual(oneRowFrame(preset, Math.PI / 2, "walk", 0.1), { col: 1, mirror: false });
assert.deepEqual(oneRowFrame(preset, -Math.PI / 2, "walk", 0.9), { col: 2, mirror: true });
assert.deepEqual(oneRowFrame(preset, Math.PI, "attack", 5), { col: 3, mirror: false });
assert.equal(oneRowFrame(preset, 0, "attack", 5, true).col, 5);
assert.equal(oneRowDeathFrame(preset, 0, 0).col, 6);
assert.equal(oneRowDeathFrame(preset, 0, 2).col, 7);
assert.equal(oneRowDeathFrame(preset, Math.PI / 2, 0).col, 7);
