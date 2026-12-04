// Run: npx tsx src/game/beams.test.ts
import assert from "node:assert/strict";
import { BEAM_DEFAULTS, beamAxes, beamLightAt, beamOf, beamReach } from "./beams";

const near = (a: number[], b: number[]) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} / ${b}`));
near(beamAxes(90, 0).direction, [1, 0, 0]);
near(beamAxes(90, 0).across, [0, 0, 1]);
near(beamAxes(90, 0).down, [0, -1, 0]);
near(beamAxes(0, -90).direction, [0, -1, 0]);

const beam = beamOf({ length: 99, flare: -1, round: false });
assert.equal(beam.length, 8);
assert.equal(beam.flare, 0);
assert.equal(beam.round, false);
assert.deepEqual(beamOf(undefined), BEAM_DEFAULTS);

// straight down: lit under it, not beside, behind or past its end
const down = beamOf({ flare: 0, length: 2 });
assert.ok(beamLightAt(down, 0, -1, 0) > 0.9);
assert.equal(beamLightAt(down, 1, -1, 0), 0);
assert.equal(beamLightAt(down, 0, 1, 0), 0);
assert.equal(beamLightAt(down, 0, -2.1, 0), 0);
assert.ok(beamReach(down) > 2);
console.log("beams ok");
