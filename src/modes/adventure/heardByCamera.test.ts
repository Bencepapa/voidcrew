import assert from "node:assert/strict";
import { PerspectiveCamera } from "three";
import { heardByCamera } from "./heardByCamera";

// at the origin, looking north (-z)
const camera = new PerspectiveCamera(60, 1.5);
camera.updateMatrixWorld();

const ahead = heardByCamera(camera, { x: 0, y: 0, z: -2 });
assert.equal(ahead.pan, 0);
assert.equal(ahead.gain, 1);

const right = heardByCamera(camera, { x: 3, y: 0, z: -7 });
assert.ok(right.pan > 0 && right.pan <= 0.8);
assert.ok(right.gain < 1);
assert.equal(heardByCamera(camera, { x: -3, y: 0, z: -7 }).pan, -right.pan);

// far off: still audible; off the picture: not wholly in one ear
const far = heardByCamera(camera, { x: 100, y: 0, z: -100 });
assert.equal(far.gain, 0.3);
assert.equal(far.pan, 0.8);
