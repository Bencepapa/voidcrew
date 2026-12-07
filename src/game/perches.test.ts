import assert from "node:assert/strict";
import { readPerches, reshapePropPerches } from "./perches";

const common = { id: "tree-1", pose: "sit", tags: [" tree ", "tree", "shade"] };
const normalized = { id: "tree-1", pose: "sit", tags: ["tree", "shade"], capacity: 1 };
const billboard = { ...common, anchor: { u: 2, v: -.5, extra: true }, facing: 500, other: "ignored" };
const model = { ...common, pose: "hang", capacity: 3.8, facing: -2, point: { x: -1.5, y: 2, z: 0.3, extra: true } };
const points = { ...common, points: [{ u: -.4, v: .27 }, { u: .8, v: 1.5 }] };
const area = { ...common, capacity: 0, area: { u0: .9, v0: 2, u1: .1, v1: -.3, extra: true }, density: 2.9 };

assert.equal(readPerches(undefined, "texture"), undefined);
assert.equal(readPerches({}, "texture"), undefined);
assert.deepEqual(readPerches([], "billboard"), []);
assert.deepEqual(readPerches([null, billboard, billboard], "billboard"),
  [{ ...normalized, facing: 360, anchor: { u: 1, v: 0 } }]);
assert.deepEqual(readPerches([billboard, model], "model"),
  [{ ...normalized, pose: "hang", capacity: 3, facing: 0, point: { x: -1.5, y: 2, z: 0.3 } }]);
assert.deepEqual(readPerches([model, points, { ...area, id: "area" }], "texture"), [
  { ...normalized, points: [{ u: 0, v: .27 }, { u: .8, v: 1 }] },
  { ...normalized, id: "area", area: { u0: .1, v0: 0, u1: .9, v1: 1 }, density: 2 },
]);
const zeroDensity = readPerches([{ ...area, density: -5 }], "texture")?.[0];
assert(zeroDensity && "density" in zeroDensity);
assert.equal(zeroDensity.density, 0);
assert.deepEqual(readPerches([
  { ...billboard, id: "bad id" }, { ...billboard, pose: "fly" }, { ...billboard, tags: [1] },
  { ...billboard, tags: [" "] }, { ...billboard, tags: new Array(1) },
  { ...billboard, facing: "90" }, { ...billboard, capacity: Infinity }, { ...billboard, anchor: { u: NaN, v: 0 } },
], "billboard"), []);
assert.deepEqual(readPerches([{ ...model, point: { x: "0", y: 1, z: 0 } }], "model"), []);
assert.deepEqual(readPerches([
  { ...points, points: [] }, { ...points, points: [{ u: 0, v: 0 }, null] },
  { ...points, area: area.area }, { ...area, density: undefined }, { ...area, area: { u0: 0, v0: 0, u1: 1 } },
], "texture"), []);
assert.deepEqual(readPerches([null, { ...model, point: {} }, model], "prop"), readPerches([model], "model"));

const anchor = readPerches([{ ...common, anchor: { u: .25, v: .75 } }], "billboard");
const point = reshapePropPerches(anchor, "model", 4, 2);
assert.deepEqual(point, [{ ...normalized, point: { x: -1, y: 1.5, z: 0 } }]);
assert.deepEqual(reshapePropPerches(point, "billboard", 4, 2), anchor);
