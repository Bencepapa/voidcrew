import assert from "node:assert/strict";
import { doorLeafMotion, type DoorType } from "../game/doorTypes";
import { DOOR_HALVES, doorFaceHalf, doorHalfColumns } from "./doorHalf";
import { createReliefWallGeometry } from "./reliefMesh";

const type: DoorType = { name: "Split", leaf: "door1", frame: "doorframe1", motion: "split", hinge: "left", swingTo: "front", angle: 90 };
const width = 0.8;
const center = 0.1;
const left = doorLeafMotion(type, width, 1, center, -1);
const right = doorLeafMotion(type, width, 1, center, 1);
assert(Math.abs(left.closedX + width / 4 - center) < 1e-8);
assert(Math.abs(right.closedX - width / 4 - center) < 1e-8);
assert(Math.abs(right.openX - left.openX - 1.5 * width) < 1e-8);
assert.equal(left.openY + right.openY, 0);

for (const columns of [1, 5, 8]) {
  for (const leaf of DOOR_HALVES) {
    const front = doorFaceHalf(leaf, 1);
    const back = doorFaceHalf(leaf, -1);
    assert.equal(front, leaf);
    assert.equal(back, -leaf);
    const window = doorHalfColumns(front, columns);
    assert.equal(window.materialU(window.first / columns), leaf === -1 ? 0 : 0.5);
    assert.equal(window.materialU(window.end / columns), leaf === -1 ? 0.5 : 1);
  }
}

for (const smooth of [false, true]) {
  for (const smoothLod of [1, 2]) {
    for (const half of DOOR_HALVES) {
      const data = Float32Array.from({ length: 5 * 4 }, (_, i) => i % 5 >= 3 ? 0.8 : 0.2);
      const solid = new Uint8Array(data.length).fill(1);
      const { geometry, aoMap } = createReliefWallGeometry({ width: 5, height: 4, data, solid }, {
        wallWidth: width / 2, wallHeight: 1, levels: 4, minIsland: 0, depth: 0.1, aoRadius: 1,
        doorHalf: half, smooth, smoothHoles: smooth, smoothLod, flushEdges: false, holeBackZ: -0.02,
      });
      const uv = geometry.getAttribute("uv");
      const ao = geometry.getAttribute("uv1");
      const index = geometry.getIndex()!;
      const faceVertices = Array.from({ length: geometry.groups[0].count }, (_, i) => index.getX(i));
      const values = faceVertices.map(i => uv.getX(i));
      assert(Math.abs(Math.min(...values) - (half === -1 ? 0 : 0.5)) < 1e-6);
      assert(Math.abs(Math.max(...values) - (half === -1 ? 0.5 : 1)) < 1e-6);
      assert(Math.abs(Math.min(...faceVertices.map(i => ao.getX(i)))) < 1e-6);
      assert(Math.abs(Math.max(...faceVertices.map(i => ao.getX(i))) - 1) < 1e-6);
      const depth = geometry.getAttribute("position").getZ(faceVertices[0]);
      assert(Math.abs(depth - (half === -1 ? 0 : 0.06)) < 1e-6, "both halves use the full texture's depth baseline");
      geometry.dispose();
      aoMap.dispose();
    }
  }
}
