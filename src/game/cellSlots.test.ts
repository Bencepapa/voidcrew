// Run: npx tsx src/game/cellSlots.test.ts
import assert from "node:assert/strict";
import { canOccupy, layerLoad, slotLayer, slotOffsets, SLOT_OFFSET, type SlotOccupant, type SlotType } from "./cellSlots";
import type { Direction } from "./types";

const types: Record<string, SlotType> = {
  wolf: {}, ogre: { wide: true }, bat: { elevation: 0.6 }, bigBat: { elevation: 0.6, wide: true },
  vacuum: { passive: { fleeMs: 1, fleeSpeed: 1 } }, crawler: { crawler: true }, turret: { stationary: true },
};
const typeOf = (name: string) => types[name];
let nextId = 0;
const npc = (type: string, x: number, y: number, facing: Direction = "N", extra: Partial<SlotOccupant> = {}): SlotOccupant => ({
  id: nextId++, type, cell: { x, y }, from: { x, y }, y: 0, fromY: 0, moveStart: -1e9, moveMs: 900, facing, diedAt: null, ...extra,
});
const cell = { x: 5, y: 5 };
const now = 0;

// ---- layers
assert.equal(slotLayer(types.wolf), "ground");
assert.equal(slotLayer(types.bat), "air");
assert.equal(slotLayer(types.vacuum), null, "the harmless ones take no slot");
assert.equal(slotLayer(types.crawler), null);

// ---- one alone: the middle
{
  const wolf = npc("wolf", 5, 5);
  assert.deepEqual(slotOffsets([wolf], typeOf, now).get(wolf.id), { x: 0, y: 0 });
}
// ---- two: left and right across the way the first faces
{
  const a = npc("wolf", 5, 5, "N");
  const b = npc("wolf", 5, 5, "N");
  const slots = slotOffsets([a, b], typeOf, now);
  // facing north, left is west (-x)
  assert.deepEqual(slots.get(a.id), { x: -SLOT_OFFSET, y: 0 });
  assert.deepEqual(slots.get(b.id), { x: SLOT_OFFSET, y: 0 });
  const east = slotOffsets([npc("wolf", 5, 5, "E", { id: 100 }), npc("wolf", 5, 5, "E", { id: 101 })], typeOf, now);
  // facing east, left is north (-y)
  assert.deepEqual(east.get(100), { x: 0, y: -SLOT_OFFSET });
  assert.deepEqual(east.get(101), { x: 0, y: SLOT_OFFSET });
  // a newcomer walking in from the right takes the right, though its id comes first
  const there = npc("wolf", 5, 5, "N", { id: 201 });
  const comer = npc("wolf", 5, 5, "N", { id: 200, from: { x: 6, y: 5 }, moveStart: now - 100 });
  const sides = slotOffsets([there, comer], typeOf, now);
  assert.deepEqual(sides.get(201), { x: -SLOT_OFFSET, y: 0 });
  assert.deepEqual(sides.get(200), { x: SLOT_OFFSET, y: 0 });
}
// ---- capacity: two on the ground; a wide one alone
{
  const a = npc("wolf", 5, 5);
  const b = npc("wolf", 5, 5);
  const mover = npc("wolf", 5, 6);
  assert.equal(canOccupy([a], typeOf, mover, cell, now), true, "a second one fits");
  assert.equal(canOccupy([a, b], typeOf, mover, cell, now), false, "a third doesn't");
  const ogre = npc("ogre", 5, 5);
  assert.equal(canOccupy([ogre], typeOf, mover, cell, now), false, "a wide one fills the cell");
  assert.equal(canOccupy([a], typeOf, npc("ogre", 5, 6), cell, now), false, "and goes nowhere another stands");
  assert.equal(canOccupy([], typeOf, npc("ogre", 5, 6), cell, now), true);
  assert.equal(canOccupy([npc("turret", 5, 5)], typeOf, mover, cell, now), false, "a fixture on the floor fills it too");
  assert.equal(canOccupy([a, npc("wolf", 5, 5, "N", { friendly: true })], typeOf, mover, cell, now), false);
  assert.equal(canOccupy([npc("wolf", 5, 5, "N", { friendly: true })], typeOf, mover, cell, now), false, "a townsperson fills it as before");
  // one walking out still holds it until it's gone; a dead one holds nothing
  const leaving = npc("wolf", 5, 4, "N", { from: { x: 5, y: 5 }, moveStart: now - 100 });
  assert.equal(layerLoad([a, leaving], typeOf, cell, "ground", now), 2);
  assert.equal(layerLoad([a, leaving], typeOf, cell, "ground", now + 1000), 1);
  assert.equal(layerLoad([a, npc("wolf", 5, 5, "N", { diedAt: now })], typeOf, cell, "ground", now), 1);
  // the harmless ones slip past (and are slipped past)
  assert.equal(canOccupy([a, b], typeOf, npc("vacuum", 5, 6), cell, now), true);
  assert.equal(canOccupy([a, npc("vacuum", 5, 5)], typeOf, mover, cell, now), true);
  // under a bridge is another surface
  assert.equal(canOccupy([a, b], typeOf, mover, cell, now, 1), true);
}
// ---- the air: its own two slots, over whatever stands below
{
  const wolves = [npc("wolf", 5, 5), npc("wolf", 5, 5)];
  const bat = npc("bat", 5, 6);
  assert.equal(canOccupy(wolves, typeOf, bat, cell, now), true, "a bat flies over two wolves");
  assert.equal(canOccupy([npc("ogre", 5, 5)], typeOf, bat, cell, now), true, "and over an ogre");
  const bats = [npc("bat", 5, 5), npc("bat", 5, 5)];
  assert.equal(canOccupy([...wolves, bats[0]], typeOf, bat, cell, now), true, "2 wolves + 2 bats");
  assert.equal(canOccupy([...wolves, ...bats], typeOf, bat, cell, now), false, "not a third bat");
  assert.equal(canOccupy(bats, typeOf, npc("wolf", 5, 6), cell, now), true, "a wolf walks in under two bats");
  assert.equal(canOccupy([bats[0]], typeOf, npc("bigBat", 5, 6), cell, now), false, "a wide flier fills the air alone");
  // each layer is placed on its own: a lone bat over two wolves is in the middle
  const slots = slotOffsets([...wolves, bats[0]], typeOf, now);
  assert.deepEqual(slots.get(bats[0].id), { x: 0, y: 0 });
  assert.notDeepEqual(slots.get(wolves[0].id), { x: 0, y: 0 });
  assert.equal(slotOffsets([npc("vacuum", 5, 5)], typeOf, now).size, 0, "no slot: drawn where it is");
}
console.log("cellSlots ok");
