// Run: npx tsx src/render/lightningBolt.test.ts
import assert from "node:assert/strict";
import { BOLT_MAX_SEGMENTS, boltRandom, displace, generateBolt } from "./lightningBolt";

// the same seed gives the same bolt, another seed another one
assert.deepEqual(generateBolt(90, boltRandom(7)), generateBolt(90, boltRandom(7)));
assert.notDeepEqual(generateBolt(90, boltRandom(7)), generateBolt(90, boltRandom(8)));

// displacement keeps the ends and doubles the segments each pass
const line = displace([0, 0], [0, 10], 3, 0.3, boltRandom(1));
assert.equal(line.length, 9);
assert.deepEqual(line[0], [0, 0]);
assert.deepEqual(line[8], [0, 10]);

for (let seed = 1; seed < 200; seed++) {
  const bolt = generateBolt(200, boltRandom(seed));
  const main = bolt.filter((s) => s.brightness === 1);
  assert.equal(main.length, 32);
  assert.ok(bolt.length <= BOLT_MAX_SEGMENTS);
  const branches = bolt.length - main.length;
  assert.ok(branches >= 8 && branches <= 24 && branches % 8 === 0, `branches ${branches}`);
  // from high in the sky down to the horizon, about the azimuth, never below it
  assert.ok(main[0].a[1] >= 55, "starts high");
  assert.ok(main[main.length - 1].b[1] <= 5, "reaches the horizon");
  for (const s of bolt) {
    for (const p of [s.a, s.b]) {
      assert.ok(p[1] >= 0 && p[1] <= 90, `elevation ${p[1]}`);
      assert.ok(Math.abs(p[0] - 200) < 50, `azimuth ${p[0]}`);
    }
  }
  // consecutive main segments join up
  for (let i = 1; i < main.length; i++) assert.deepEqual(main[i].a, main[i - 1].b);
}

// no branches when asked (Low)
assert.equal(generateBolt(0, boltRandom(3), 0).length, 32);

console.log("lightningBolt ok");
