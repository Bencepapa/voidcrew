import assert from "node:assert/strict";
import {
  averageEdgeProfile,
  blendWallSeam,
  edgeWeight,
  profileDepthAt,
  wallMeetings,
  type WallSeam,
  type WallSeamProfilePiece,
} from "./reliefSeams";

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

const localize = (profile: readonly WallSeamProfilePiece[], top: number) => profile.map((piece) => ({
  y0: top - piece.y0,
  y1: top - piece.y1,
  z0: piece.z0,
  z1: piece.z1,
}));

// The target at a height is the average of the two faces' edge profiles.
const plinthA: WallSeamProfilePiece[] = [
  { y0: 2, y1: 1.6, z0: 0.03, z1: 0.03 },
  { y0: 1.6, y1: 0, z0: 0, z1: 0 },
];
const plinthB: WallSeamProfilePiece[] = [
  { y0: 2, y1: 1.6, z0: 0.02, z1: 0.02 },
  { y0: 1.6, y1: 0, z0: 0, z1: 0 },
];
const target = averageEdgeProfile([plinthA, plinthB]);
assert.ok(Math.abs(profileDepthAt(target, 1.8) - 0.025) < 1e-6);
assert.ok(Math.abs(profileDepthAt(target, 1.4) - 0) < 1e-6);
assert.ok(Math.abs(profileDepthAt(target, 0.5) - 0) < 1e-6);

// A flat neighbour only pulls the target halfway to the plane.
const againstFlat = averageEdgeProfile([plinthA, [{ y0: 2, y1: 0, z0: 0, z1: 0 }]]);
assert.ok(Math.abs(profileDepthAt(againstFlat, 1.8) - 0.015) < 1e-6);
assert.ok(Math.abs(profileDepthAt(againstFlat, 0.5) - 0) < 1e-6);

// Both faces of a corner use the same world profile, so their edge z agrees
// at every height - even when they are different bands of a wall.
const worldProfile = averageEdgeProfile([
  [{ y0: 2, y1: 0, z0: 0.08, z1: 0.02 }],
  [{ y0: 1, y1: 0, z0: 0.04, z1: 0 }],
]);
const tall = localize(worldProfile, 2);
const short = localize(worldProfile, 1);
const tallSeam: WallSeam = { sides: [{ width: 0.3, depth: tall }, { width: 0.3, depth: tall }] };
const shortSeam: WallSeam = { sides: [{ width: 0.3, depth: short }, { width: 0.3, depth: short }] };
for (let worldY = 0; worldY <= 1; worldY += 0.05) {
  const atTallEdge = blendWallSeam(0.2, 0, 2 - worldY, 1, 2, tallSeam);
  const atShortEdge = blendWallSeam(0.2, 0, 1 - worldY, 1, 1, shortSeam);
  assert.ok(Math.abs(atTallEdge - atShortEdge) < 1e-9, `corner z differs at ${worldY}`);
  assert.ok(Math.abs(atTallEdge - profileDepthAt(worldProfile, worldY)) < 1e-9);
}

// Inside the band the plinth stays plinth-like: its variation along y is not
// flattened to one constant.
const variance = (values: number[]) => {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
};
const ys = Array.from({ length: 101 }, (_, i) => i / 100);
const original = ys.map((y) => profileDepthAt(plinthA, 2 - y));
const blended = ys.map((y) => blendWallSeam(
  profileDepthAt(plinthA, 2 - y), 0, y, 1, 2,
  { sides: [{ width: 0.3, depth: localize(target, 2) }, null] },
));
assert.ok(variance(blended) > variance(original) * 0.6, "plinth profile was flattened");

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
