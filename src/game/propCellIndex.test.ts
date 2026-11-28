import assert from "node:assert/strict";
import { propsAtCell } from "./propCellIndex";
import type { PropSpec } from "./types";

const cell = { x: 1, y: 11 };
const other = { x: 11, y: 1 };
const original: PropSpec[] = [
  { prop: "crate1", cell, at: "center" },
  { prop: "puddle_prop", cell: other, at: "center" },
  { prop: "crate1", cell, at: "N" },
];
assert.deepEqual(propsAtCell(undefined, cell), []);
assert.deepEqual(propsAtCell(original, cell), [original[0], original[2]]);
assert.deepEqual(propsAtCell(original, other), [original[1]]);
assert.deepEqual(propsAtCell(original, { x: 0, y: 0 }), []);

const edited = [{ ...original[0], cell: other }, original[1]];
assert.deepEqual(propsAtCell(edited, cell), []);
assert.deepEqual(propsAtCell(edited, other), edited);
assert.deepEqual(propsAtCell(original, cell), [original[0], original[2]]);
