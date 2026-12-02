import assert from "node:assert/strict";
import { averageReliefBorder } from "./reliefCalibration";
import { createReliefWallGeometry } from "./reliefMesh";

for (const smooth of [false, true]) {
  const borderGray = 64 / 255;
  const grid = {
    width: 5, height: 3,
    data: Float32Array.from([
      borderGray, 1, 1, 1, borderGray,
      borderGray, 1, 1, 1, borderGray,
      borderGray, 1, 1, 1, borderGray,
    ]),
  };
  const options = { wallWidth: 1, wallHeight: 1, depth: 0.1, smooth, levels: 5, minIsland: 1, aoRadius: 2, joinEdges: 1 };
  const legacy = createReliefWallGeometry(grid, options);
  const calibrated = createReliefWallGeometry(grid, { ...options, reliefZero: averageReliefBorder(grid) });
  const recessed = createReliefWallGeometry(grid, { ...options, reliefZero: 1 });
  assert.ok(Math.abs(legacy.maxZ) < 1e-8);
  assert.ok(Math.abs(calibrated.maxZ - 0.1 * (1 - borderGray)) < 1e-7);
  assert.ok(calibrated.edge?.every(({ z0, z1 }) => Math.abs(z0) < 1e-7 && Math.abs(z1) < 1e-7));
  assert.ok(recessed.edge?.every(({ z0, z1 }) => z0 < 0 && z1 < 0));
  for (const result of [legacy, calibrated, recessed]) {
    result.geometry.dispose();
    result.aoMap.dispose();
  }
}
