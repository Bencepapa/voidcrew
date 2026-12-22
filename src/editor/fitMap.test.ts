import assert from "node:assert/strict";
import { fitPixels, sameShape } from "./fitMap";

assert.equal(sameShape({ width: 64, height: 64 }, { width: 512, height: 512 }), true);
assert.equal(sameShape({ width: 100, height: 33 }, { width: 200, height: 67 }), true, "rounding");
assert.equal(sameShape({ width: 64, height: 64 }, { width: 64, height: 32 }), false);
assert.equal(sameShape({ width: 128, height: 64 }, { width: 64, height: 128 }), false);

const px = (...values: number[]) => new Uint8ClampedArray(values.flatMap(v => [v, v, v, 255]));
const two = { data: px(0, 100, 200, 40), width: 2, height: 2 };
assert.deepEqual(fitPixels(two, 2, 2), two.data, "the same size is the same picture");
assert.deepEqual(fitPixels(two, 4, 2), px(0, 0, 100, 100, 200, 200, 40, 40), "enlarged without blur");
assert.deepEqual(fitPixels(two, 1, 1), px(85), "shrunk to the average");
assert.equal(fitPixels(two, 3, 5).length, 3 * 5 * 4);
