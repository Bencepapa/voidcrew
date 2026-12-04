// Run: npx tsx src/game/particleTuning.test.ts
import assert from "node:assert/strict";
import { particleTuningOf } from "./particleTuning";

assert.deepEqual(particleTuningOf({}), {});
assert.deepEqual(particleTuningOf({ ownLight: 7, flyBlink: 0, flyArea: NaN }), { ownLight: 1, flyBlink: 0 });
console.log("particle tuning ok");
