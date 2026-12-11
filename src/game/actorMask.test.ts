import assert from "node:assert/strict";
import { coverPixels, maskEmpty, paintBrush } from "./actorMask";

const data = new Uint8ClampedArray(8 * 4 * 4);
const clip = { x: 4, y: 0, w: 4, h: 4 };
const painted = (channel: number) => Array.from({ length: 32 }, (_, i) => i).filter(i => data[i * 4 + channel]);

assert.equal(maskEmpty(data), true);
// a square dab on the cell's left edge never reaches into the next cell
paintBrush(data, 8, clip, 4, 1, 2, "square", 1, 255);
assert.deepEqual(painted(1), [4, 12]);
assert.deepEqual(painted(0), []);
assert.equal(maskEmpty(data), false);
// round leaves the corners
paintBrush(data, 8, clip, 6, 2, 4, "round", 0, 255);
assert.equal(painted(0).includes(4), false);
assert.equal(painted(0).includes(14), true);
paintBrush(data, 8, clip, 4, 1, 2, "square", 1, 0);
assert.deepEqual(painted(1), []);

// only opaque figure pixels under the channel cover
const figure = new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 0, 7, 8, 9, 255]);
const mask = new Uint8ClampedArray([255, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 255]);
assert.deepEqual([...coverPixels(figure, mask, 0)], [1, 2, 3, 255, 0, 0, 0, 0, 0, 0, 0, 0]);
