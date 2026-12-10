import assert from "node:assert/strict";
import { cropCells, evenSlicing, frameRect, moveCut, repackSheet, slicedCell, trimToFit } from "./sheetSlicing";

// a 2 x 6 sheet, one column, two rows of uneven height: the pixel's red is its source row
const src = { width: 2, height: 6, data: new Uint8ClampedArray(2 * 6 * 4) };
for (let y = 0; y < 6; y++) for (let x = 0; x < 2; x++) src.data.set([y + 1, 0, 0, 255], (y * 2 + x) * 4);
const reds = (p: { data: Uint8ClampedArray; width: number }) => Array.from({ length: p.data.length / 4 / p.width }, (_, y) => p.data[y * p.width * 4]);

const even = evenSlicing(2, 6, 1, 2);
assert.deepEqual(even.ys, [0, 3, 6]);
assert.deepEqual(reds(repackSheet(src, even)), [1, 2, 3, 4, 5, 6]);

// the cut moved down: the top frame gets its feet back, the shorter one stands on its cell's bottom
const cut = { ...even, ys: moveCut(even.ys, 1, 4, 6) };
assert.deepEqual(slicedCell(cut), [2, 4]);
assert.deepEqual(reds(repackSheet(src, cut)), [1, 2, 3, 4, 0, 0, 5, 6]);

// a frame moved on its own; what falls off the sheet is empty
const moved = { ...even, shifts: [[0, -1], [0, 1]] as [number, number][] };
assert.deepEqual(frameRect(moved, 0, 1), { x: 0, y: 4, w: 2, h: 3 });
assert.deepEqual(reds(repackSheet(src, moved)), [0, 1, 2, 5, 6, 0]);

// cuts never cross
assert.deepEqual(moveCut([0, 3, 6], 1, 99, 6), [0, 5, 6]);
assert.deepEqual(moveCut([0, 3, 6], 0, -5, 6), [0, 3, 6]);

// over the size limit: empty margin is cut off every cell alike, never pixels
const tall = repackSheet(src, cut); // 2 x 8, the second cell's top two rows empty
assert.deepEqual(trimToFit(tall, 1, 2, 8), { top: 0, side: 0 });
assert.equal(trimToFit(tall, 1, 2, 6), null); // the first cell is full
const spaced = repackSheet(src, { ...even, shifts: [[0, -1], [0, 3]] }); // both cells' top row empty
assert.equal(trimToFit(spaced, 1, 2, 4)?.top, 1);
assert.deepEqual(reds(cropCells(spaced, 1, 2, 1, 0)), [1, 2, 0, 0]);
