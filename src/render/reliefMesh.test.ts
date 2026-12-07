import assert from "node:assert/strict";
import { createReliefWallGeometry } from "./reliefMesh";

const grid = {
  width: 8,
  height: 4,
  data: Float32Array.from({ length: 32 }, (_, i) => i % 8 === 5 ? 1 : 0),
};
for (const smooth of [false, true]) {
  const { geometry, aoMap } = createReliefWallGeometry(grid, {
    wallWidth: 2, wallHeight: 1, depth: 0.2, levels: 4, minIsland: 1,
    aoRadius: 1, flushEdges: false, smooth, uvWindow: [0.5, 0.75],
  });
  geometry.computeBoundingBox();
  assert.equal(geometry.boundingBox!.min.x, -1);
  assert.equal(geometry.boundingBox!.max.x, 1);
  assert.ok(geometry.boundingBox!.max.z > 0.19);
  const uv = geometry.getAttribute("uv");
  const aoUV = geometry.getAttribute("uv1");
  const frontIndices = geometry.index!.array.slice(0, geometry.groups[0].count);
  const frontU = Array.from(frontIndices, (i) => uv.getX(i));
  const frontAoU = Array.from(frontIndices, (i) => aoUV.getX(i));
  assert.equal(Math.min(...frontU), 0.5);
  assert.equal(Math.max(...frontU), 0.75);
  assert.equal(Math.min(...frontAoU), 0);
  assert.equal(Math.max(...frontAoU), 1);
  geometry.dispose();
  aoMap.dispose();
}

// a hybrid cutout's jambs: left out where shallower than minJambDepth (a fence's - see viewport/fenceLod.ts)
{
  const size = 16;
  const bars = {
    width: size,
    height: size,
    data: Float32Array.from({ length: size * size }, (_, i) => ((i % size) % 4 === 0 ? 1 : 0.5)),
    solid: Uint8Array.from({ length: size * size }, (_, i) => ((i % size) % 4 < 2 ? 1 : 0)),
  };
  const build = (depth: number, minJambDepth?: number, skipJambs?: boolean, smoothLod?: number) => {
    const { geometry, aoMap } = createReliefWallGeometry(bars, {
      wallWidth: 1, wallHeight: 1, depth, levels: 4, minIsland: 1, aoRadius: 1, flushEdges: false,
      smooth: true, smoothHoles: true, smoothCells: 16, minJambDepth, skipJambs, smoothLod,
    });
    const front = geometry.groups[0].count / 3;
    const positions = geometry.getAttribute("position");
    const planar = Array.from({ length: positions.count }, (_, i) => positions.getZ(i)).every((z) => z === 0);
    const all = geometry.index!.count / 3;
    geometry.dispose();
    aoMap.dispose();
    return { front, jambs: all - front, planar };
  };
  const shallow = build(0.002);
  assert.ok(shallow.jambs > 0);
  assert.deepEqual(build(0.002, 0.003), { ...shallow, jambs: 0 });
  // (deep ones stay, unless the least depth is past any relief)
  assert.ok(build(0.2).jambs > 0 && build(0.2, 0.003).jambs > 0);
  assert.equal(build(0.2, undefined, true).jambs, 0);
  assert.deepEqual(build(0, undefined, true, 1024), { front: 2, jambs: 0, planar: true });
}
