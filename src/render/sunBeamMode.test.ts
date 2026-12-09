// Run: npx tsx src/render/sunBeamMode.test.ts
import assert from "node:assert/strict";
import { effectiveSunBeamMode, isSunBeamMode, raymarchSteps } from "./sunBeamMode";

assert.equal(isSunBeamMode("raymarch"), true);
assert.equal(isSunBeamMode("slices"), true);
assert.equal(isSunBeamMode("volume"), false);
assert.equal(effectiveSunBeamMode("slices", null), "slices");
assert.equal(effectiveSunBeamMode("raymarch", null), "raymarch");
assert.equal(effectiveSunBeamMode(undefined, null), "raymarch");
assert.equal(effectiveSunBeamMode("slices", "raymarch"), "raymarch");
assert.equal(effectiveSunBeamMode("raymarch", "slices"), "slices");
assert.equal(effectiveSunBeamMode("raymarch", "nonsense"), "raymarch");
assert.equal(raymarchSteps(0.25), 18);
assert.equal(raymarchSteps(0), 16);
assert.equal(raymarchSteps(1), 24);
assert.equal(raymarchSteps(5), 24);
assert.equal(raymarchSteps(NaN), 24);
