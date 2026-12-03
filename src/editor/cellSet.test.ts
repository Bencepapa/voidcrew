// Run: npx tsx src/editor/cellSet.test.ts
import assert from "node:assert/strict";
import {
  addRect, boundsOf, cellKey, clipCells, emptyCells, hasCell, islandsOf,
  listCells, removeRect, toggleCell,
} from "./cellSet";

const empty = emptyCells();
assert.deepEqual(listCells(empty), []);
assert.equal(boundsOf(empty), null);
assert.deepEqual(islandsOf(empty), []);

const origin = { x: 0, y: 0 };
const single = toggleCell(empty, origin);
assert.equal(cellKey({ x: -2, y: 10 }), "-2,10");
assert.equal(hasCell(empty, origin), false);
assert.equal(hasCell(single, origin), true);
assert.deepEqual(boundsOf(single), { x0: 0, y0: 0, x1: 0, y1: 0 });
assert.deepEqual(toggleCell(single, origin), empty);
assert.equal(hasCell(single, origin), true);

// Both axes are reversed when adding the rectangle, and one when removing.
const square = addRect(single, { x0: 2, y0: 2, x1: 0, y1: 0 });
assert.equal(single.size, 1);
assert.equal(square.size, 9);
const lShape = removeRect(square, { x0: 2, y0: 0, x1: 1, y1: 1 });
assert.equal(square.size, 9);
assert.deepEqual(listCells(lShape), [
  { x: 0, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: 2 },
  { x: 1, y: 2 },
  { x: 2, y: 2 },
]);
assert.deepEqual(islandsOf(lShape), [listCells(lShape)]);
assert.deepEqual(boundsOf(lShape), { x0: 0, y0: 0, x1: 2, y1: 2 });

const ring = toggleCell(square, { x: 1, y: 1 });
assert.equal(hasCell(ring, { x: 1, y: 1 }), false);
assert.equal(ring.size, 8);
assert.deepEqual(islandsOf(ring), [listCells(ring)]);

// Insert the islands out of order. The diagonal neighbor stays separate.
const separated = new Set(["10,3", "3,3", ...ring, "-1,0", "-2,0"]);
const original = [...separated];
assert.deepEqual(islandsOf(separated), [
  [{ x: -2, y: 0 }, { x: -1, y: 0 }, ...listCells(ring)],
  [{ x: 3, y: 3 }],
  [{ x: 10, y: 3 }],
]);
assert.deepEqual(boundsOf(separated), { x0: -2, y0: 0, x1: 10, y1: 3 });
assert.deepEqual(clipCells(separated, 3, 3), ring);
assert.deepEqual(listCells(clipCells(separated, 2, 2)), [
  { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 },
]);
assert.deepEqual(clipCells(separated, 0, 3), empty);
assert.deepEqual(clipCells(separated, 3, 0), empty);
assert.deepEqual([...separated], original);
