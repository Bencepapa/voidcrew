import assert from "node:assert/strict";
import { compactPropShadows, writePropShadowInstance } from "./propShadowInstances";

const matrices = new Float32Array(16 * 3);
const opacities = new Float32Array(3);
const transform = (x: number) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1];
const props = new Map([
  ["behindDoor", { matrix: transform(3), opacity: 0.8 }],
  ["near", { matrix: transform(5), opacity: 0.4375 }],
  ["farImpostor", { matrix: transform(7), opacity: 0.5 }],
  ["raised", { matrix: transform(9), opacity: 0.3125 }],
]);
let visible = new Set(["near", "raised"]);
const submit = () => compactPropShadows(props, ([id]) => visible.has(id), (index, [, { matrix, opacity }]) => {
  writePropShadowInstance(matrices, opacities, index, matrix, opacity);
});

assert.equal(submit(), 2);
assert.deepEqual([...matrices.slice(0, 32)], [...transform(5), ...transform(9)]);
assert.deepEqual([...opacities.slice(0, 2)], [0.4375, 0.3125]);

props.set("behindDoor", { matrix: transform(4), opacity: 0.625 });
props.delete("near");
visible = new Set(["behindDoor", "near"]);
assert.equal(submit(), 1);
assert.deepEqual([...matrices.slice(0, 16)], transform(4));
assert.equal(opacities[0], 0.625);
visible.clear();
assert.equal(submit(), 0);
