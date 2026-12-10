// Run: npx tsx src/modes/adventure/cameraSelection.test.ts
import assert from "node:assert/strict";
import type { AdventureCamera, CameraView } from "../../game/adventureCameraTypes";
import { chooseCamera, readAdventureCameras } from "./cameraSelection";

const main: CameraView = { id: "main", pos: [2, 0.8, 3], lookAt: [3, 0.2, 2], fov: 50 };
const side: CameraView = { ...main, id: "side" };
const hall: AdventureCamera = {
  id: "hall",
  area: [[1, 1, 8, 6], [3, 8, 5, 9]],
  views: [main, side],
  viewZones: [{ area: [1, 1, 4, 6], view: "main" }, { area: [5, 1, 8, 6], view: "side" }],
};
const study: AdventureCamera = { id: "study", area: [[9, 1, 14, 6]], views: [main] };
const cameras = [hall, study];

assert.equal(chooseCamera([], 3, 2), undefined);
assert.deepEqual(chooseCamera(cameras, 0, 0), { camera: hall, view: main }, "a spot no area covers takes the closest camera");
assert.deepEqual(chooseCamera(cameras, 5, 9), { camera: hall, view: main }, "secondary rectangle and default view");
assert.deepEqual(chooseCamera(cameras, 5, 2), { camera: hall, view: side }, "start directly in the matching zone");

const start = chooseCamera(cameras, 4, 2);
assert.deepEqual(start, { camera: hall, view: main });
assert.equal(chooseCamera(cameras, 5, 2, start), start, "keep the main view one cell into the next zone");
const panned = chooseCamera(cameras, 6, 2, start);
assert.deepEqual(panned, { camera: hall, view: side });
assert.equal(chooseCamera(cameras, 4, 2, panned), panned, "view hysteresis works in both directions");
assert.deepEqual(chooseCamera(cameras, 3, 2, panned), start);
assert.equal(chooseCamera(cameras, 9, 2, panned), panned, "keep the shot one cell into the adjacent camera");

const cut = chooseCamera(cameras, 10, 2, panned);
assert.deepEqual(cut, { camera: study, view: main });
assert.equal(chooseCamera(cameras, 8, 2, cut), cut);
assert.deepEqual(chooseCamera(cameras, 7, 2, cut), panned, "a cut starts in the destination camera's matching zone");
assert.equal(chooseCamera(cameras, 16, 2, cut), cut, "retain the camera in gaps");

assert.deepEqual(readAdventureCameras(undefined), []);
assert.deepEqual(readAdventureCameras([null, { ...hall, views: [{ ...main, fov: 0 }] }]), []);
assert.deepEqual(readAdventureCameras([{ ...hall, viewZones: [{ area: [1, 1, 8, 6], view: "missing" }] }])[0].viewZones, []);

console.log("cameraSelection ok");
