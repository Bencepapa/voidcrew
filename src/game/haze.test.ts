// Run: npx tsx src/game/haze.test.ts
import assert from "node:assert/strict";
import { HAZE_DEFAULTS, hazeOf } from "./haze";

assert.deepEqual(hazeOf(undefined), HAZE_DEFAULTS);
assert.deepEqual(hazeOf({ width: 99, speed: -1, strength: NaN }), { ...HAZE_DEFAULTS, width: 6, speed: 0 });
console.log("haze ok");
