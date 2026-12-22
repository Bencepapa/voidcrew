import assert from "node:assert/strict";
import { createSceneChanges, deckTextureChange, kitShape, sameHeights } from "./sceneChanges";

const pending = createSceneChanges();
pending.add("props", ["bed"]);
pending.add("props", ["bed", "table"]);
pending.add("actors", ["bat"]);
const taken = pending.take();
assert.deepEqual([...taken.changes.props], ["bed", "table"]);
assert.deepEqual([...taken.changes.actors], ["bat"]);
assert.deepEqual(taken.whole, []);
// (given once)
assert.equal(pending.take().changes.props.size, 0);
pending.addWhole({ kind: "door", id: "gate" });
assert.deepEqual(pending.take().whole, [{ kind: "door", id: "gate" }]);
assert.deepEqual(pending.take().whole, []);

const set = { diffuse: "a", normal: "n", depth: "d", pixelArt: true };
const shape = kitShape(set, { relief: 1, normal: 1, rough: 0.5 });
// another picture, normal map or shine: the geometry stands
const repainted = kitShape({ ...set, ...{ diffuse: "b", normal: "m" } }, { relief: 1, normal: 2, metal: 1 });
assert.equal(deckTextureChange([shape, shape], repainted), "maps");
// the depth map elsewhere: to be looked at
assert.equal(deckTextureChange([shape], kitShape({ ...set, depth: "e" }, { relief: 1 })), "depth");
// another relief, filter or an added map: built again
for (const other of [kitShape(set, { relief: 2 }), kitShape({ ...set, pixelArt: false }, { relief: 1 }),
  kitShape({ ...set, surface: "s", depth: "e" }, { relief: 1 })]) assert.equal(deckTextureChange([shape], other), "build");
assert.equal(deckTextureChange([], shape), "none");

const grid = (cells: number[], solid?: number[]) => ({ width: 2, height: cells.length / 2, data: new Float32Array(cells), solid: solid && new Uint8Array(solid) });
assert.ok(sameHeights(grid([0, 0.5, 1, 1]), grid([0, 0.5, 1, 1])));
assert.ok(!sameHeights(grid([0, 0.5, 1, 1]), grid([0, 0.5, 1, 0.9])));
assert.ok(!sameHeights(grid([0, 0.5]), grid([0, 0.5, 1, 1])));
// (a hole cut into the same heights is another relief)
assert.ok(!sameHeights(grid([0, 1]), grid([0, 1], [1, 0])));
assert.ok(sameHeights(grid([0, 1], [1, 0]), grid([0, 1], [1, 0])));
