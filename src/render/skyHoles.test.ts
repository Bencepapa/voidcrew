// Run: npx tsx src/render/skyHoles.test.ts
import assert from "node:assert/strict";
import { createSkyRayTest, type LightBakeMap } from "./bakeOcclusion";
import { createSkyProbeOrigins } from "./skyProbeOrigins";
import { SKY_MASK, type SkyHoles } from "./skyHoles";

// solid but for the left half of the picture / its top half
const leftOpen = Uint8Array.from({ length: SKY_MASK ** 2 }, (_, i) => (i % SKY_MASK < SKY_MASK / 2 ? 0 : 1));
const topOpen = Uint8Array.from({ length: SKY_MASK ** 2 }, (_, i) => (i < SKY_MASK ** 2 / 2 ? 0 : 1));
const map = { width: 1, height: 1, cells: [["floor"]], floorHeights: [[0]], ceilingHeights: [[1]] } as unknown as LightBakeMap;
const trace = (skyHoles?: SkyHoles) => createSkyRayTest({ ...map, skyHoles }, { width: 1, cells: [] });
const from = (holes: SkyHoles | undefined, x: number, y: number, z: number, d: [number, number, number]) => trace(holes)(x, y, z, d);

// the north face: seen from the cell its left is west
const wall: SkyHoles = { masks: [leftOpen], faces: [[3, 0, 1, 0, 1, 0]], ceilings: [] };
assert.equal(from(wall, -0.25, 0.4, 0, [0, 0.2, -1]), true);
assert.equal(from(wall, 0.25, 0.4, 0, [0, 0.2, -1]), false);
assert.equal(from(undefined, -0.25, 0.4, 0, [0, 0.2, -1]), false);
// its top half: only a ray that meets the wall high up gets through
const high: SkyHoles = { masks: [topOpen], faces: [[3, 0, 1, 0, 1, 0]], ceilings: [] };
assert.equal(from(high, 0, 0.6, 0, [0, 0.4, -1]), true);
assert.equal(from(high, 0, 0.1, 0, [0, 0.2, -1]), false);
// a ceiling with its picture's top (toward +z) open
const roof: SkyHoles = { masks: [topOpen], faces: [], ceilings: [[0, 0]] };
assert.equal(from(roof, 0, 0.5, 0.25, [0, 1, 0]), true);
assert.equal(from(roof, 0, 0.5, -0.25, [0, 1, 0]), false);
console.log("skyHoles ok");

// under a roof the room's own samples look for the sky through the hole, and nothing is sampled out on the walls
{
  const room = { ...map, height: 2, cells: [["wall"], ["floor"]], floorHeights: [[0], [0]], ceilingHeights: [[1], [1]], skySurfaces: new Uint8Array(2), skyHoles: { masks: [leftOpen], faces: [[7, 0, 1, 0, 1, 0]], ceilings: [] } } as unknown as LightBakeMap;
  const origin = createSkyProbeOrigins(room, { width: 1, cells: [] });
  assert.ok(origin(1, 0, 0, 1)! < 0.001);
  assert.ok(origin(1, 0, 1, 1)! < 1);
  assert.equal(origin(0, 0, 1, 0), undefined);
}
