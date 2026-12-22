import assert from "node:assert/strict";
import { changedDoorLooks, doorStructure } from "./doorStructure";

const door = { cell: { x: 2, y: 1 }, kind: "standard", facing: "E" };
// the look, the sounds and the interaction leave the scene around the door as it is; which way it faces does not
assert.deepEqual(doorStructure({ ...door, type: "a", leafTexture: "b", frameTexture: "c", label: "d", labelVertical: true, offset: 0.2, sounds: {}, interaction: {} }), door);
assert.notDeepEqual(doorStructure({ ...door, facing: "N" }), door);

const other = { ...door, cell: { x: 5, y: 1 } };
assert.deepEqual([...changedDoorLooks([door, other], [door, { ...other, type: "gate" }])], ["5,1"]);
assert.deepEqual([...changedDoorLooks([{ ...door, offset: 0.4 }, other], [door, other])], ["2,1"]);
assert.deepEqual([...changedDoorLooks([door], [{ ...door }])], []);
// (a door without an entry of its own is a plain one: giving it one changes nothing by itself)
assert.deepEqual([...changedDoorLooks(undefined, [door])], []);
assert.deepEqual([...changedDoorLooks(undefined, [{ ...door, label: "3" }])], ["2,1"]);
