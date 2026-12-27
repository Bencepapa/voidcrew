// Run: npx tsx src/render/sunBeamSpecs.test.ts
import assert from "node:assert/strict";
import { beamOf } from "../game/beams";
import type { LightBakeMap, Occluders } from "./bakeOcclusion";
import { SKY_MASK, type SkyHoles } from "./skyHoles";
import { MAX_BEAM_LENGTH, placedBeam, sunBeamsOf } from "./sunBeamSpecs";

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
assert.deepEqual(beam.mask, mask);
assert.equal(beam.holes.length, SKY_MASK ** 2 / 2);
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

// Thin curtain panel just inside the window (box heights are in wall heights).
const panel = { minX: -0.5, maxX: 0, minY: -0.02, maxY: 1, minZ: -0.449, maxZ: -0.439 };
const boxes = { width: 1, cells: [[panel]] };
assert.deepEqual(sunBeamsOf(map, boxes, 1.2, sky), []);
const halfPanel = { width: 1, cells: [[{ ...panel, maxX: -0.25 }]] };
const [uncovered] = sunBeamsOf(map, halfPanel, 1.2, sky);
assert.deepEqual(uncovered.rect, [0.25, 0, 0.25, 1]);
assert.equal(uncovered.holes.length, SKY_MASK ** 2 / 4);
assert.ok(uncovered.holes.every(([u, row]) =>
  !uncovered.mask[Math.floor(row * SKY_MASK) * SKY_MASK + Math.floor((0.25 + 0.25 * u) * SKY_MASK)]));
assert.ok(uncovered.mask.every((solid, i) => solid === Number(i % SKY_MASK < 8 || i % SKY_MASK >= 16)));
assert.notEqual(uncovered.mask, mask);
assert.equal(mask[0], 0);
const skyOnly = { width: 1, cells: [[{ ...panel, skyOnly: true }]] };
assert.deepEqual(sunBeamsOf(map, skyOnly, 1.2, sky)[0], beam);

const longRoom = {
  ...map, height: 8,
  cells: Array.from({ length: 8 }, () => ["floor" as const]),
  floorHeights: Array.from({ length: 8 }, () => [0]),
  ceilingHeights: Array.from({ length: 8 }, () => [1]),
};
const lowSun = { ...sky, elevation: 0 };
const wardrobe = { minX: -0.5, maxX: 0, minY: 0, maxY: 1, minZ: 1.75, maxZ: 2.25 };
const furniture = { width: 1, cells: [undefined, undefined, [wardrobe]] };
const [long] = sunBeamsOf(longRoom, none, 1.2, lowSun);
const [short] = sunBeamsOf(longRoom, furniture, 1.2, lowSun);
assert.equal(long.length, MAX_BEAM_LENGTH);
assert.ok(Math.abs(short.length - (wardrobe.minZ + 0.49) / short.direction[2]) < 1e-6);
assert.deepEqual(short.mask, mask);
assert.deepEqual(short.holes, long.holes);

const shaft = placedBeam(longRoom, furniture, 1.2, [-0.25, 0.6, 0], beamOf({ yaw: 180, pitch: 0, length: 6 }), 0xffffff);
assert.equal(shaft?.length, wardrobe.minZ);

// Optional timing for 40 fully open 32×32 masks with six cells of reach and local blockers.
if (process.env.BENCH_SUN_BEAMS) {
  const width = 40, height = 8;
  const dense = {
    ...longRoom, width, height,
    cells: Array.from({ length: height }, () => Array<"floor">(width).fill("floor")),
    floorHeights: Array.from({ length: height }, () => Array<number>(width).fill(0)),
    ceilingHeights: Array.from({ length: height }, () => Array<number>(width).fill(1)),
    skyHoles: {
      ...skyHoles, masks: [new Uint8Array(SKY_MASK ** 2)],
      faces: Array.from({ length: width }, (_, x): SkyHoles["faces"][number] => [x * 4 + 3, 0, 1, 0, 1, 0]),
    },
  };
  const local: Occluders = { width, cells: Array.from({ length: width * height }, (_, i) => {
    const x = i % width, z = Math.floor(i / width);
    return z === 0 ? undefined : [{ minX: x - 0.1, maxX: x + 0.1, minY: 0, maxY: 0.08, minZ: z - 0.1, maxZ: z + 0.1 }];
  }) };
  const far: Occluders = { width, cells: local.cells.map((boxes, i) => {
    const x = i % width;
    return Math.floor(i / width) === 5
      ? [...(boxes ?? []), { minX: x - 0.5, maxX: x + 0.5, minY: 0, maxY: 1, minZ: 5.2, maxZ: 5.3 }]
      : boxes;
  }) };
  const scenarios: [string, Occluders][] = [["far stop", far], ["local boxes", local], ["empty", { width, cells: [] }]];
  for (const [label, occluders] of scenarios) {
    const run = () => sunBeamsOf(dense, occluders, 1.2, lowSun);
    assert.equal(run().length, width);
    for (let i = 0; i < 10; i++) run();
    const times = Array.from({ length: 31 }, () => {
      const start = performance.now();
      run();
      return performance.now() - start;
    }).sort((a, b) => a - b);
    console.log(`40 beams, ${label}: median ${times[15].toFixed(2)} ms, p95 ${times[29].toFixed(2)} ms`);
  }
}
console.log("sunBeamSpecs ok");

// an upright shaft starts on the wall: its opening is vertical, from the window's upper edge to its lower one
{
  const steep = { yaw: 180, pitch: -40, length: 2, width: 1, height: 0.6, round: false };
  const upright = placedBeam(longRoom, furniture, 1.2, [-0.25, 0.7, 0], beamOf({ ...steep, upright: true }), 0xffffff)!;
  assert.ok(Math.abs(upright.origin[1] - 1) < 1e-9 && Math.abs(upright.origin[2]) < 1e-9);
  assert.deepEqual(upright.v.map((v) => Math.round(v * 1000) / 1000 + 0), [0, -0.6, 0]);
  const square = placedBeam(longRoom, furniture, 1.2, [-0.25, 0.7, 0], beamOf(steep), 0xffffff)!;
  assert.ok(square.origin[1] < 0.95);
}
