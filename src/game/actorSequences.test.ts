import assert from "node:assert/strict";
import { parseRows, poseRow, rolesOf, sequenceOf, sequencesOf, withSequence } from "./actorSequences";
import { sheetLayout } from "./actorSheets";
import { actorDefinitionOf, readActorDefinition } from "./sharedActorDefinition";

assert.deepEqual(parseRows("2, 1,3,1", 3), [1, 0, 2, 0]);
assert.deepEqual(parseRows("", 3), []);
for (const bad of ["4", "0", "1,,2", "a"]) assert.equal(parseRows(bad, 3), undefined);

let layout = sheetLayout(5, ["idle", "walk", "walk", "attack", "hit", "die", "wreck"]);
layout = withSequence(layout, "walk", [1, 0, 2, 0]);
layout = withSequence(layout, "hit", [4, 3]);
assert.deepEqual(sequenceOf(layout, "walk"), [1, 0, 2, 0]);
assert.equal(layout.hitRow, 4);
// older readers get one role a row; the row shared with standing stays "idle"
const roles = rolesOf(sequencesOf(layout), 7);
assert.deepEqual(roles, ["idle", "walk", "walk", "attack", "hit", "die", "wreck"]);

// published and read back, the order and the repeats stay
const written = actorDefinitionOf({
  name: "x", width: 50, height: 70, cols: 5, roles, sequences: sequencesOf(layout), directions: layout.directions ?? [], offsets: [],
  worldHeight: 1, normal: null,
} as never);
written.directions = Array.from({ length: 8 }, () => ({ col: 0, mirror: false }));
const read = readActorDefinition(written)!;
assert.deepEqual(sheetLayout(5, read.roles, read.directions, read.sequences).walkRows, [1, 0, 2, 0]);
assert.equal(readActorDefinition({ ...written, sequences: { walk: [9] } }), undefined);

// once through, then over
assert.deepEqual([0, 100, 200, 349, 350].map(ms => poseRow([3, 4], ms, 350, 70)), [3, 3, 4, 4, undefined]);
assert.equal(poseRow([1, 2, 3, 4, 5, 6], 400, 320, 90), 5);
