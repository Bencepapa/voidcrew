import assert from "node:assert/strict";
import { createSceneChanges, deckTextureChange, kitShape } from "./sceneChanges";

const pending = createSceneChanges();
pending.add("props", ["bed"]);
pending.add("props", ["bed", "table"]);
pending.add("actors", ["bat"]);
const taken = pending.take()!;
assert.deepEqual([...taken.props], ["bed", "table"]);
assert.deepEqual([...taken.actors], ["bat"]);
// (given once)
assert.equal(pending.take()!.props.size, 0);
// one change that needs a build takes the others along
pending.add("items", ["key"]);
pending.addWhole();
assert.equal(pending.take(), null);
assert.equal(pending.take()!.items.size, 0);

const set = { diffuse: "a", normal: "n", depth: "d", pixelArt: true };
const shape = kitShape(set, { relief: 1, normal: 1, rough: 0.5 });
// another picture, normal map or shine: the geometry stands
assert.equal(kitShape({ ...set, ...{ diffuse: "b", normal: "m" } }, { relief: 1, normal: 2, metal: 1 }), shape);
assert.equal(deckTextureChange([shape, shape], shape), "maps");
// another relief, filter or an added map: built again
for (const other of [kitShape({ ...set, depth: "e" }, { relief: 1 }), kitShape(set, { relief: 2 }), kitShape({ ...set, pixelArt: false }, { relief: 1 }),
  kitShape({ ...set, surface: "s" }, { relief: 1 })]) assert.equal(deckTextureChange([shape], other), "build");
assert.equal(deckTextureChange([], shape), "none");
