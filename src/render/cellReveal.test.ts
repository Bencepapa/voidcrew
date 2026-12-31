import assert from "node:assert/strict";
import { easeReveal, revealSets, type CellReveal } from "./cellReveal";

const reveal: CellReveal = { width: 2, height: 2, levels: Uint8Array.from([255, 80, 0, 255]) };
const { known, lit } = revealSets(reveal);
assert.deepEqual([...known], ["0,0", "1,0", "1,1"]);
assert.deepEqual([...lit], ["0,0", "1,1"]);

// (interleaved: the other byte of each pair is left alone)
const bytes = Uint8Array.from([7, 255, 7, 255, 7, 255, 7, 255]);
const shown = new Float32Array(4).fill(255);
assert.equal(easeReveal(shown, undefined, 0.016, bytes, 2, 1), false, "without a reveal nothing changes");
assert.equal(easeReveal(shown, reveal, 0.016, bytes, 2, 1), true);
assert.ok(bytes[3] > 80 && bytes[3] < 255, "fades");
assert.equal(bytes[1], 255);
for (let i = 0; i < 200; i++) easeReveal(shown, reveal, 0.016, bytes, 2, 1);
assert.deepEqual([...bytes], [7, 255, 7, 80, 7, 0, 7, 255]);
assert.equal(easeReveal(shown, reveal, 0.016, bytes, 2, 1), false, "settled");
assert.equal(easeReveal(shown, undefined, Infinity, bytes, 2, 1), true);
assert.deepEqual([...bytes], [7, 255, 7, 255, 7, 255, 7, 255]);
