import assert from "node:assert/strict";
import type { FenceModelSpec } from "../../game/fences";
import { fenceModelShape } from "./fenceModelShape";

const layered: FenceModelSpec = { form: "mid", height: 0.6, thickness: 0, layers: 3, cross: "diagonal" };
const shapeOf = (spec: FenceModelSpec) => fenceModelShape(spec, "deck", id => id === "leaf").shape;

assert.deepEqual(shapeOf({ ...layered, seed: 1, jitter: 0 }), shapeOf({ ...layered, seed: 6, jitter: 0 }));
assert.notDeepEqual(shapeOf({ ...layered, seed: 1 }), shapeOf({ ...layered, seed: 6 }));
assert.deepEqual(shapeOf({ ...layered, top: "leaf", thickness: 0.2 }), shapeOf(layered));
assert.notDeepEqual(shapeOf({ ...layered, texture: "leaf" }), shapeOf(layered));
assert.deepEqual(shapeOf({ ...layered, texture: "unknown" }), shapeOf(layered));
