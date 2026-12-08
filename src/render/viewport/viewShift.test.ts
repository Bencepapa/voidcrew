// Run: npx tsx src/render/viewport/viewShift.test.ts
import assert from "node:assert/strict";
import { stepShift } from "./viewShift";

assert.equal(stepShift(0, 0, 0.016), 0);
const a = stepShift(0, -300, 0.016);
assert.ok(a < 0 && a > -300, "eases toward the goal");
let x = 0;
for (let i = 0; i < 200; i++) x = stepShift(x, 200, 0.016);
assert.equal(x, 200, "arrives exactly");

console.log("viewShift: ok");
