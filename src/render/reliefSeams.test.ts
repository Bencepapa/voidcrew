import assert from "node:assert/strict";
import { blendWallSeam, edgeWeight, meanEdgeDepth, wallMeetings } from "./reliefSeams";

assert.equal(edgeWeight(0, 0), 0);
assert.equal(edgeWeight(0, 0.12), 1);
assert.equal(edgeWeight(0.06, 0.12), 0.5);
assert.equal(edgeWeight(0.12, 0.12), 0);
assert.equal(edgeWeight(0.2, 0.12), 0);
assert.ok(edgeWeight(0.01, 0.12) > edgeWeight(0.02, 0.12));
assert.ok(edgeWeight(0.0001, 0.12) > 0.99999);

const seam = { sides: [{ width: 0.12, depth: -0.02 }, null] } as const;
assert.equal(blendWallSeam(0.04, 0, 0.5, 1, 1, { sides: [...seam.sides] }), -0.02);
assert.equal(blendWallSeam(0.04, 0.5, 0.5, 1, 1, { sides: [...seam.sides] }), 0.04);
assert.equal(blendWallSeam(0.04, 0.5, 0, 1, 1, { sides: [...seam.sides], top: 0.12 }), 0);
assert.equal(meanEdgeDepth([{ y0: 1, y1: 0.5, z0: 0, z1: 0.125 }, { y0: 0.5, y1: 0, z0: 0, z1: 0 }]), 0.03125);

const panel = (x: number, z: number, rotY = 0, y = 0.5, height = 1) => ({ x, z, y, rotY, width: 1, height });
const first = panel(0, 0.5);
const pair = (panels: ReturnType<typeof panel>[]) => wallMeetings(panels).map(({ a, b, mode }) => [a.panel, a.side, b.panel, b.side, mode]);
assert.deepEqual(pair([first, panel(1, 0.5)]), [[0, 1, 1, 0, 0]]);
assert.deepEqual(pair([first, panel(0.5, 0, Math.PI / 2)]), [[0, 1, 1, 0, 1]]);
assert.deepEqual(pair([first, panel(0.5, 1, -Math.PI / 2)]), [[0, 1, 1, 0, -1]]);
assert.deepEqual(pair([first, panel(1, 0.5, 0, 1.5)]), []);
assert.deepEqual(pair([first, panel(0.5, 0, Math.PI / 2), panel(1, 0.5)]), []);
assert.deepEqual(pair([first, panel(1, 0.5, 0, 0.25, 0.5), panel(0.5, 0, Math.PI / 2, 0.75, 0.5)]),
  [[0, 1, 1, 0, 0], [0, 1, 2, 0, 1]]);
