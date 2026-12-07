import assert from "node:assert/strict";
import type { PropType } from "../../game/props";
import type { PropSpec } from "../../game/types";
import { propBuildInput, propBuildKey, propSets } from "./propModelInputs";

const pillar: PropSpec = { prop: "pillar1", cell: { x: 0, y: 0 }, at: "center" };
const fence: PropSpec = { ...pillar, prop: "fence_edge" };
const map = {
  props: [pillar, fence],
  floorHeights: [[0]],
  ceilingHeights: [[2]],
  wallTextureAt: (x: number, y: number) => x === 1 && y === 0 ? "nearby" : undefined,
};
const inputs = {
  wallHeight: 3,
  primarySet: "deck",
  isTextureSetId: (id: string | undefined) => id === "nearby" || id === "painted",
  propTypes: { pillar1: { kind: "pillar", size: [0.26, 1, 0.26], shaft: 0.16, flare: 0.1 } satisfies PropType },
  propHeight: () => 2,
};

assert.equal(propBuildKey(map, pillar, 0, inputs), "pillar1||6|nearby");
assert.equal(propBuildKey(map, { ...pillar, texture: "painted" }, 0, inputs), "pillar1|painted|6|painted");
assert.equal(propBuildKey(map, { ...pillar, texture: "missing" }, 0, inputs), "pillar1|missing|6|deck");

const fenceKey = propBuildKey(map, fence, 1, inputs);
assert.match(fenceKey, /^fence\|/);
const paintedFence = { ...fence, texture: "painted" };
assert.notEqual(propBuildKey({ ...map, props: [pillar, paintedFence] }, paintedFence, 1, inputs), fenceKey);
const fenceInput = (spec: PropSpec, neighbors: PropSpec[] = []) =>
  propBuildInput({ ...map, props: [spec, ...neighbors] }, spec, 0, inputs);
const moved: PropSpec = { ...fence, cell: { x: 8, y: 7 }, at: "E", elevation: 0.1, rotation: 90 };
assert.deepEqual(fenceInput(moved), { key: fenceKey, fencePose: { x: 0, z: 0, yaw: -Math.PI / 2 } });
assert.deepEqual(fenceInput({ ...moved, at: "W" }).fencePose, { x: -1, z: 0, yaw: -Math.PI / 2 });
assert.equal(fenceInput({ ...moved, texture: "missing", fence: { opaque: true, top: "painted" } }).key, fenceKey);
assert.notEqual(fenceInput({ ...fence, fence: { height: 0.75 } }).key, fenceKey);
assert.notEqual(fenceInput({ ...fence, fence: { thickness: 0.1, top: "painted" } }).key,
  fenceInput({ ...fence, fence: { thickness: 0.1 } }).key);
assert.notEqual(fenceInput({ ...fence, fence: { deco: { every: 1, post: true } } }).key, fenceKey);

const mid: PropSpec = { ...fence, prop: "fence_mid", rotation: 90 };
const east: PropSpec = { ...mid, cell: { x: 1, y: 0 } };
const north: PropSpec = { ...mid, cell: { x: 0, y: -1 } };
assert.equal(fenceInput(mid, [east]).key, fenceInput(mid, [north]).key);
assert.notEqual(fenceInput(mid, [east]).key, fenceInput(mid, [east, north]).key);
const block: PropSpec = { ...fence, prop: "fence_block" };
assert.notEqual(fenceInput(block).key, fenceInput(block, [{ ...block, cell: { x: 1, y: 0 } }]).key);

const shrub: PropSpec = { ...mid, texture: "painted", fence: { cross: "diagonal", layers: 3, jitter: 0 } };
assert.equal(fenceInput(shrub).key, fenceInput({ ...shrub, rotation: 0, cell: { x: 8, y: 6 } }).key);
assert.notEqual(fenceInput(shrub).key, fenceInput({ ...shrub, fence: { ...shrub.fence, cross: "axes" } }).key);
assert.deepEqual(propSets({ kind: "box", size: [1, 1, 1], side: "side", top: "top" }, "deck"), ["side", "top"]);

const plate: PropSpec = { ...pillar, prop: "plate1" };
const plateInputs = {
  ...inputs,
  propTypes: { plate1: { kind: "operable", model: "plate", size: [0.62, 0.05, 0.62] } satisfies PropType },
  floorSetAt: (_map: unknown, x: number) => x === 0 ? "deck" : "painted",
};
const plateInput = (spec: PropSpec) => propBuildInput(map, spec, 0, plateInputs);
const original = plateInput(plate);
assert.equal(original.floor?.floorSet, "deck");
assert.notEqual(plateInput({ ...plate, cell: { x: 1, y: 0 } }).key, original.key);
assert.notEqual(plateInput({ ...plate, operable: { gap: 0 } }).key, original.key);
assert.equal(plateInput({ ...plate, operable: { hold: false } }).key, original.key);
assert.equal(plateInput({ ...plate, operable: { look: "box" } }).floor, undefined);
