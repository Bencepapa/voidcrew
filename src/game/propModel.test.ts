import assert from "node:assert/strict";
import { fitModel, inspectGlb, MODEL_MAX_BYTES, modelYaw } from "./propModel";

function glb(json: object): ArrayBuffer {
  let text = JSON.stringify(json);
  while (text.length % 4) text += " ";
  const body = new TextEncoder().encode(text);
  const data = new ArrayBuffer(20 + body.length);
  const view = new DataView(data);
  [0x46546c67, 2, data.byteLength, body.length, 0x4e4f534a].forEach((value, i) => view.setUint32(i * 4, value, true));
  new Uint8Array(data).set(body, 20);
  return data;
}

const model = (triangles: number, extra: object = {}) => ({
  accessors: [{ count: triangles * 3 }],
  meshes: [{ primitives: [{ indices: 0, attributes: {} }] }],
  nodes: [{ mesh: 0 }],
  materials: [{}],
  ...extra,
});
const problem = (data: ArrayBuffer) => {
  const result = inspectGlb(data);
  return "problem" in result ? result.problem : undefined;
};

const good = inspectGlb(glb(model(12)));
assert.ok("info" in good);
assert.equal(good.info.triangles, 12);
assert.equal(good.info.materials, 1);

assert.equal(problem(new ArrayBuffer(8)), "notGlb");
assert.equal(problem(new ArrayBuffer(MODEL_MAX_BYTES + 1)), "tooBig");
assert.equal(problem(glb(model(12, { images: [{ uri: "wood.png" }] }))), "external");
assert.equal(problem(glb(model(12, { extensionsUsed: ["KHR_draco_mesh_compression"] }))), "compressed");
assert.equal(problem(glb(model(12, { skins: [{}] }))), "skinned");
assert.equal(problem(glb(model(0))), "empty");
// (two nodes drawing one mesh count twice)
assert.equal(problem(glb(model(6000, { nodes: [{ mesh: 0 }, { mesh: 0 }] }))), "triangles");
assert.equal(problem(glb(model(12, { materials: [{}, {}, {}, {}, {}] }))), "materials");

// a 2 x 4 x 2 model off its origin in a 1 x 1 x 1 box: a quarter size, centred, standing on the floor
const fit = fitModel([1, 2, 1], [3, 6, 3], [1, 1, 1]);
assert.equal(fit.scale, 0.25);
assert.deepEqual(fit.offset, [-0.5, -0.5, -0.5]);
// (a flat model: the flat axis does not decide)
assert.equal(fitModel([0, 0, 0], [2, 0, 1], [1, 1, 1]).scale, 0.5);

assert.equal(modelYaw(-90), 270);
assert.equal(modelYaw("x"), 0);
