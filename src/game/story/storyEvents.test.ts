// Run: npx tsx src/game/story/storyEvents.test.ts
import assert from "node:assert/strict";
import { crewTransitions, storyZoneAt } from "./storyEvents";

// transitions, once per change
{
  const prev = [{ id: "a", hp: 20, maxHp: 20 }, { id: "b", hp: 10, maxHp: 20 }, { id: "c", hp: 0, maxHp: 20 }];
  const next = [{ id: "a", hp: 0, maxHp: 20 }, { id: "b", hp: 4, maxHp: 20 }, { id: "c", hp: 0, maxHp: 20 }, { id: "d", hp: 1, maxHp: 20 }];
  assert.deepEqual(crewTransitions(prev, next), { downed: ["a"], low: ["b"] });
  // no transition: no event (a downed member stays down; a new member is ignored)
  assert.deepEqual(crewTransitions(next, next), { downed: [], low: [] });
  // revived and down again fires again
  assert.deepEqual(crewTransitions([{ id: "a", hp: 0, maxHp: 20 }], [{ id: "a", hp: 2, maxHp: 20 }]).downed, []);
  assert.deepEqual(crewTransitions([{ id: "a", hp: 2, maxHp: 20 }], [{ id: "a", hp: 0, maxHp: 20 }]).downed, ["a"]);
  // already low: not a new entry
  assert.deepEqual(crewTransitions([{ id: "a", hp: 2, maxHp: 20 }], [{ id: "a", hp: 1, maxHp: 20 }]).low, []);
}

// zones: the last matching named zone wins; unnamed zones never raise
{
  const zones = [
    { name: "hall", cells: [[2, 1, 5]] as [number, number, number][] },
    { name: "vault", cells: [[2, 3, 4]] as [number, number, number][] },
    { cells: [[2, 6, 8]] as [number, number, number][] },
  ];
  assert.equal(storyZoneAt(zones, 2, 2), "hall");
  assert.equal(storyZoneAt(zones, 3, 2), "vault");
  assert.equal(storyZoneAt(zones, 7, 2), undefined); // unnamed
  assert.equal(storyZoneAt(zones, 2, 3), undefined); // no such row
  assert.equal(storyZoneAt(undefined, 2, 2), undefined);
}

console.log("storyEvents ok");
