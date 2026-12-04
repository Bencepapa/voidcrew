// Run: npx tsx src/render/sunOnScreen.test.ts
import assert from "node:assert/strict";
import * as THREE from "three";
import { sunOnScreen } from "./sunOnScreen";

const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 100);
camera.updateMatrixWorld();
const at = new THREE.Vector2();
// looking north (-z), the sun low in the north
assert.ok(sunOnScreen(camera, 0, 10, at) > 0.9);
assert.ok(Math.abs(at.x - 0.5) < 1e-6 && at.y > 0.5);
assert.equal(sunOnScreen(camera, 180, 10, at), 0);
console.log("sunOnScreen ok");
