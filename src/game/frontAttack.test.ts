// Run: npx tsx src/game/frontAttack.test.ts
import assert from "node:assert/strict";
import { frontAttack, frontHitChance, isMelee, missileStop, partySide, pickInCell, type FrontOccupant, type StopAt } from "./frontAttack";
import type { SlotType } from "./cellSlots";
import type { Direction, GameMap } from "./types";

const types: Record<string, SlotType> = {
  wolf: {}, ogre: { wide: true }, bat: { elevation: 0.6 }, crawler: { crawler: true },
  wisp: { passive: { fleeMs: 0, fleeSpeed: 2 }, ambient: true, elevation: 0.6 },
};
const typeOf = (name: string) => types[name];
let nextId = 0;
const npc = (type: string, x: number, y: number, facing: Direction = "S", extra: Partial<FrontOccupant> = {}): FrontOccupant => ({
  id: nextId++, type, cell: { x, y }, from: { x, y }, y: 0, fromY: 0, moveStart: -1e9, moveMs: 900, facing, diedAt: null, ...extra,
});
const now = 0;
const open: StopAt = () => null;
// the party at (5,5) facing north: the front cell is (5,4); its left is west (-x)
const here = { x: 5, y: 5 };
const attack = (actors: FrontOccupant[], member: number, range = 1, stop: StopAt = open, facing: Direction = "N") =>
  frontAttack({ actors, typeOf, now, here, level: 0, facing, member, weapon: { range }, stop });

assert.equal(partySide(0), "left");
assert.equal(partySide(1), "right");
assert.equal(partySide(2), "left");
assert.equal(partySide(3), "right");
assert.equal(isMelee({ range: 1 }), true);
assert.equal(isMelee({}), true);
assert.equal(isMelee({ range: 5 }), false);
assert.equal(isMelee({ range: 2 }), true);

// ---- one enemy in front: everyone's target
{
  const wolf = npc("wolf", 5, 4);
  for (const member of [0, 1]) assert.deepEqual(attack([wolf], member), { kind: "actor", actor: wolf.id, distance: 1, cell: { x: 5, y: 4 } });
  // missiles from the back row too
  for (const member of [2, 3]) assert.equal((attack([wolf], member, 6) as { actor: number }).actor, wolf.id);
}

// ---- two side by side: front-left takes the party's left one, front-right the right one
{
  // they face the party (south): the first there stands on its own left = the party's right (east)
  const a = npc("wolf", 5, 4, "S", { id: 500 });
  const b = npc("wolf", 5, 4, "S", { id: 501 });
  // (a: the first, at its left = east = party's right; b: west = party's left - see cellSlots)
  const westOne = 501;
  const eastOne = 500;
  assert.equal((attack([a, b], 0) as { actor: number }).actor, westOne, "front-left hits the left one");
  assert.equal((attack([a, b], 1) as { actor: number }).actor, eastOne, "front-right hits the right one");
  // the back row's missiles pick by column
  assert.equal((attack([a, b], 2, 6) as { actor: number }).actor, westOne);
  assert.equal((attack([a, b], 3, 6) as { actor: number }).actor, eastOne);
  // facing south from (5,3) the same two are seen from the other side: left is east now
  const fromNorth = frontAttack({ actors: [a, b], typeOf, now, here: { x: 5, y: 3 }, level: 0, facing: "S", member: 0, weapon: { range: 1 }, stop: open });
  assert.equal((fromNorth as { actor: number }).actor, eastOne);
  // one of them dead: both hit the other
  const dead = { ...b, diedAt: -1 };
  assert.equal((attack([a, dead], 0) as { actor: number }).actor, eastOne);
  assert.equal((attack([a, dead], 1) as { actor: number }).actor, eastOne);
}

// ---- a wide one fills the cell: everyone's target
{
  const ogre = npc("ogre", 5, 4);
  assert.equal((attack([ogre], 0) as { actor: number }).actor, ogre.id);
  assert.equal((attack([ogre], 1) as { actor: number }).actor, ogre.id);
}

// ---- fliers: only when nobody stands on the ground there
{
  const bat = npc("bat", 5, 4, "S", { y: 0 });
  const wolf = npc("wolf", 5, 4);
  assert.equal((attack([bat], 0) as { actor: number }).actor, bat.id, "a lone flier is a target, melee too");
  assert.equal((attack([bat], 1, 6) as { actor: number }).actor, bat.id);
  assert.equal((attack([bat, wolf], 0) as { actor: number }).actor, wolf.id, "the ground one comes first");
  assert.equal((attack([bat, wolf], 1, 6) as { actor: number }).actor, wolf.id);
  // a crawler (no slot) only when neither layer has anyone
  const crawler = npc("crawler", 5, 4);
  assert.equal((attack([crawler, bat], 0) as { actor: number }).actor, bat.id);
  assert.equal((attack([crawler], 0) as { actor: number }).actor, crawler.id);
}

// ---- friendly, in a vent, on another level: not targets
{
  assert.equal(pickInCell([npc("wolf", 5, 4, "S", { friendly: true })], typeOf, now, { x: 5, y: 4 }, 0, "N", 0), null);
  assert.equal(pickInCell([npc("wisp", 5, 4)], typeOf, now, { x: 5, y: 4 }, 0, "N", 0), null, "a decor creature is never a target");
  assert.equal(pickInCell([npc("wolf", 5, 4, "S", { inVentUntil: 99 })], typeOf, now, { x: 5, y: 4 }, 0, "N", 0), null);
  assert.equal(pickInCell([npc("wolf", 5, 4, "S", { y: 1 })], typeOf, now, { x: 5, y: 4 }, 0, "N", 0), null, "on a ledge a wall height up");
  assert.notEqual(pickInCell([npc("wolf", 5, 4, "S", { y: 0.25 })], typeOf, now, { x: 5, y: 4 }, 0, "N", 0), null, "a step up is in reach");
}

// ---- melee: the front cell only, the front row only
{
  const far = npc("wolf", 5, 2);
  assert.deepEqual(attack([far], 0), { kind: "nothing", distance: 1, cell: { x: 5, y: 4 } }, "a swing at the air");
  assert.deepEqual(attack([npc("wolf", 5, 4)], 2), { kind: "unreachable" }, "the back row can't reach");
  const wall: StopAt = (_, to) => (to.y === 4 ? "wall" : null);
  assert.deepEqual(attack([npc("wolf", 5, 4)], 0, 1, wall), { kind: "blocked", hit: "wall", distance: 0, cell: here });
}

// ---- a long melee weapon (reach 2): two cells from the front row, the front cell from the back row
{
  assert.equal(attack([npc("wolf", 5, 3)], 0, 2).kind, "actor", "two cells from the front row");
  assert.equal(attack([npc("wolf", 5, 4)], 2, 2).kind, "actor", "the back row past the front");
  assert.equal(attack([npc("wolf", 5, 3)], 2, 2).kind, "nothing", "but not two cells from the back");
}

// ---- empty front cell: the missile flies on
{
  const far = npc("wolf", 5, 2);
  assert.deepEqual(attack([far], 1, 6), { kind: "actor", actor: far.id, distance: 3, cell: { x: 5, y: 2 } }, "it meets the first one along the way");
  assert.deepEqual(attack([npc("wolf", 5, 2)], 0, 2), { kind: "nothing", distance: 2, cell: { x: 5, y: 3 } }, "out of range: it falls short");
  const wallAt2: StopAt = (_, to) => (to.y === 2 ? "wall" : null);
  assert.deepEqual(attack([far], 0, 6, wallAt2), { kind: "blocked", hit: "wall", distance: 2, cell: { x: 5, y: 3 } }, "a wall stops it");
  const propAt3: StopAt = (_, to) => (to.y === 3 ? "prop" : null);
  assert.deepEqual(attack([far], 0, 6, propAt3), { kind: "blocked", hit: "prop", distance: 1, cell: { x: 5, y: 4 } }, "a prop stops it");
  // it goes the way the party faces (east here), not at the one north of it
  const east = npc("wolf", 8, 5);
  assert.equal((attack([far, east], 0, 6, open, "E") as { actor: number }).actor, east.id);
  // two side by side further down the corridor: the shooter's column picks
  const a = npc("wolf", 5, 1, "S", { id: 600 });
  const b = npc("wolf", 5, 1, "S", { id: 601 });
  assert.equal((attack([a, b], 0, 6) as { actor: number }).actor, 601);
  assert.equal((attack([a, b], 1, 6) as { actor: number }).actor, 600);
}

// ---- hit chance: accuracy, falloff and cover as before
{
  const weapon = { accuracy: 0.9, falloff: 0.1 };
  assert.ok(Math.abs(frontHitChance(weapon, 1) - 0.9) < 1e-9);
  assert.ok(Math.abs(frontHitChance(weapon, 3) - 0.7) < 1e-9);
  assert.ok(Math.abs(frontHitChance(weapon, 1, 0.5) - 0.45) < 1e-9);
  assert.equal(frontHitChance({ accuracy: 1 }, 1), 0.97, "never certain");
}

// ---- missileStop on a small map
{
  // 3x3: a wall at (1,0), a high floor at (2,1), the rest open
  const map = {
    width: 3, height: 3,
    cells: [["floor", "wall", "floor"], ["floor", "floor", "floor"], ["floor", "floor", "floor"]],
    floorHeights: [[0, 0, 0], [0, 0, 1], [0, 0, 0]],
    ceilingHeights: [[1, 1, 1], [1, 1, 2], [1, 1, 1]],
    props: [],
  } as unknown as Pick<GameMap, "width" | "height" | "cells" | "floorHeights" | "ceilingHeights" | "props">;
  const shut = () => false;
  const noProp = () => false;
  assert.equal(missileStop(map, { x: 1, y: 1 }, { x: 1, y: 0 }, 0.5, shut, noProp), "wall");
  assert.equal(missileStop(map, { x: 1, y: 1 }, { x: 2, y: 1 }, 0.5, shut, noProp), "wall", "a ledge above the missile");
  assert.equal(missileStop(map, { x: 1, y: 1 }, { x: 1, y: 2 }, 0.5, shut, noProp), null);
  assert.equal(missileStop(map, { x: 1, y: 2 }, { x: 1, y: 3 }, 0.5, shut, noProp), "wall", "the map's edge");
  assert.equal(missileStop(map, { x: 1, y: 1 }, { x: 1, y: 2 }, 0.5, () => true, noProp), "wall", "a shut door");
  assert.equal(missileStop(map, { x: 1, y: 1 }, { x: 1, y: 2 }, 0.5, shut, () => true), "prop");
}

console.log("frontAttack: ok");
