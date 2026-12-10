// Run: npx tsx src/game/story/storyEvents.test.ts
import assert from "node:assert/strict";
import { crewTransitions, storyLocationEvents, storyZoneAt } from "./storyEvents";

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

{
  const id = "tesztsztori-pointandclick";
  const map = { id };
  const enter = (x: number, previous?: ReturnType<typeof storyLocationEvents>["location"]) =>
    storyLocationEvents(previous, map, { x, y: 1 }, "?intro=2");
  const east = enter(11);
  assert.equal(east.mapEntered, `${id}#2`);
  assert.equal(east.areaEntered, `${id}:kelet`);
  assert.equal(enter(12, east.location).areaEntered, undefined);
  const outside = enter(10, east.location);
  assert.equal(outside.areaEntered, undefined);
  assert.equal(enter(11, outside.location).areaEntered, `${id}:kelet`);
  const west = enter(5, east.location);
  assert.equal(west.mapEntered, undefined);
  assert.equal(west.areaEntered, `${id}:nyugat`);
  assert.equal(enter(6, west.location).areaEntered, undefined);

  const authored = { id, acoustics: [{ name: "kelet", cells: [[0, 0, 1]] as [number, number, number][] }] };
  assert.equal(storyLocationEvents(undefined, authored, { x: 11, y: 1 }, "").areaEntered, undefined);
  assert.equal(storyLocationEvents(undefined, authored, { x: 1, y: 0 }, "").areaEntered, `${id}:kelet`);
  assert.equal(storyLocationEvents(undefined, authored, { x: 1, y: 1 }, "").areaEntered, `${id}:nyugat`);
  assert.equal(storyLocationEvents(east.location, { id: "another-map" }, { x: 11, y: 1 }, "").areaEntered, undefined);
}

console.log("storyEvents ok");
