// Run: npx tsx src/render/sunBeamSpecs.test.ts
import assert from "node:assert/strict";
import type { LightBakeMap } from "./bakeOcclusion";
import { SKY_MASK, type SkyHoles } from "./skyHoles";
import { sunBeamsOf } from "./sunBeamSpecs";

// open in its left half
const mask = Uint8Array.from({ length: SKY_MASK ** 2 }, (_, i) => (i % SKY_MASK < SKY_MASK / 2 ? 0 : 1));
// the north face of the only cell
const skyHoles: SkyHoles = { masks: [mask], faces: [[3, 0, 1, 0, 1, 0]], ceilings: [] };
const map = { width: 1, height: 1, cells: [["floor"]], floorHeights: [[0]], ceilingHeights: [[1]], skyHoles } as unknown as LightBakeMap;
const none = { width: 1, cells: [] };
const sky = { color: 0xffffff, intensity: 3, domeIntensity: 0, azimuth: 0, elevation: 30 };

const [beam, ...rest] = sunBeamsOf(map, none, 1.2, sky);
assert.equal(rest.length, 0);
assert.deepEqual(beam.origin, [-0.5, 1.2, -0.5]);
assert.deepEqual(beam.u, [0.5, 0, 0]);
assert.deepEqual(beam.v, [0, -1.2, 0]);
assert.ok(beam.direction[2] > 0 && beam.direction[1] < 0);
// across the one cell: stopped by the far wall
assert.ok(beam.length > 0.9 && beam.length < 1.3);
assert.equal(beam.clear, 1);
// the sun on the room's side of the wall, or no sun at all
assert.equal(sunBeamsOf(map, none, 1.2, { ...sky, azimuth: 180 }).length, 0);
assert.equal(sunBeamsOf(map, none, 1.2, { ...sky, intensity: 0 }).length, 0);
// something outside shades the whole opening
const wall = { width: 1, cells: [[{ minX: -0.5, maxX: 0.5, minY: 0, maxY: 3, minZ: -0.5, maxZ: -0.45 }]] };
assert.equal(sunBeamsOf(map, wall, 1.2, sky).length, 0);
// a hole in the roof, the sun straight above
const roof = { ...map, skyHoles: { masks: [mask], faces: [], ceilings: [[0, 0]] } } as unknown as LightBakeMap;
const [down] = sunBeamsOf(roof, none, 1.2, { ...sky, elevation: 90 });
assert.ok(Math.abs(down.length - 1.2) < 0.1);
console.log("sunBeamSpecs ok");
