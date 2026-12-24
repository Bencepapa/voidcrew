// Run: npx tsx src/game/partySlots.test.ts
import assert from "node:assert/strict";
import { assignSlots, moveToSlot, reachable } from "./partySlots";

const ids = ["a", "b"];
const two = [{ id: "a", hp: 5 }, { id: "b", hp: 5 }];
assert.deepEqual(reachable(two, [0, 2], true), [two[0]], "melee: the front row only");
assert.deepEqual(reachable(two, [0, 2], false), two, "a shot reaches anyone");
assert.deepEqual(reachable([{ id: "a", hp: 0 }, two[1]], [0, 2], true), [two[1]], "the front row fallen: the back one");
assert.deepEqual(assignSlots(ids, {}), [0, 1], "joined in order: the front row");
assert.deepEqual(assignSlots(ids, { a: 0, b: 2 }), [0, 2], "a member may stand in the back row with only two");
assert.deepEqual(assignSlots(ids, { a: 3, b: 3 }), [3, 0], "a clash: the first keeps it, the other takes the first free place");
assert.deepEqual(assignSlots(["a", "b", "c"], { a: 1 }), [1, 0, 2], "unchosen members fill the free places");
assert.deepEqual(assignSlots(ids, { a: 9, b: -1 }), [0, 1], "invalid slots are ignored");

// moving to a free place, to an occupied one (swap), to its own
assert.deepEqual(moveToSlot(ids, {}, "b", 2), { a: 0, b: 2 });
assert.deepEqual(moveToSlot(ids, {}, "a", 1), { a: 1, b: 0 });
assert.deepEqual(moveToSlot(ids, { a: 0, b: 2 }, "a", 0), { a: 0, b: 2 });
assert.deepEqual(moveToSlot(ids, {}, "a", 7), { a: 0, b: 1 }, "out of range: unchanged");
console.log("partySlots ok");
