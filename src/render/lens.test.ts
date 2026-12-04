import assert from "node:assert/strict";
import { cameraLens, cameraToScreen, lensK, pickPoint, screenToCamera, shownPoint } from "./lens";

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

assert.equal(lensK(0), 0);
assert.equal(lensK(-1), 0);
assert.equal(lensK(Number.NaN), 0);
assert.equal(lensK(20), lensK(8));
assert.ok(lensK(8) > lensK(1));

// off: untouched
assert.deepEqual(screenToCamera({ x: 0.7, y: -0.4 }, 1.6, 0), { x: 0.7, y: -0.4 });
assert.deepEqual(cameraToScreen({ x: 0.7, y: -0.4 }, 1.6, 0), { x: 0.7, y: -0.4 });

for (const aspect of [16 / 9, 1, 9 / 19.5]) {
  for (const k of [lensK(0.25), lensK(1), lensK(4), lensK(8)]) {
    // the corners meet the corners, and no point of the screen looks outside the rendered picture
    for (const [x, y] of [[1, 1], [-1, 1], [1, -1]]) {
      const p = screenToCamera({ x, y }, aspect, k);
      near(p.x, x);
      near(p.y, y);
    }
    for (let i = -10; i <= 10; i++) {
      for (let j = -10; j <= 10; j++) {
        const x = i / 10;
        const y = j / 10;
        const p = screenToCamera({ x, y }, aspect, k);
        assert.ok(Math.abs(p.x) <= 1 + 1e-9 && Math.abs(p.y) <= 1 + 1e-9);
        // there and back
        const back = cameraToScreen(p, aspect, k);
        near(back.x, x);
        near(back.y, y);
      }
    }
    // barrel: the middle of an edge comes from further in than the corner's end of it (straight lines bow out)
    assert.ok(screenToCamera({ x: 0, y: 1 }, aspect, k).y < 1);
  }
}

// the middle stays the middle
assert.deepEqual(screenToCamera({ x: 0, y: 0 }, 1.5, 0.5), { x: 0, y: 0 });
assert.deepEqual(cameraToScreen({ x: 0, y: 0 }, 1.5, 0.5), { x: 0, y: 0 });

// through a camera: its lens of the frame, the aspect from its projection
const camera = { userData: {} as Record<string, unknown>, projectionMatrix: { elements: [1, 0, 0, 0, 0, 2] } };
assert.equal(cameraLens(camera), 0);
assert.deepEqual(pickPoint(camera, { x: 0.5, y: 0.5 }), { x: 0.5, y: 0.5 });
camera.userData.lens = 0.4;
assert.deepEqual(pickPoint(camera, { x: 0.5, y: 0.5 }), screenToCamera({ x: 0.5, y: 0.5 }, 2, 0.4));
const round = shownPoint(camera, pickPoint(camera, { x: 0.3, y: -0.8 }));
near(round.x, 0.3);
near(round.y, -0.8);
