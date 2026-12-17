// Eye of the Beholder style combat (Void Fantasy only; Void Crew keeps the aiming overlay - see combat.ts):
// no aiming. A crewmate's attack goes at the cell straight in front of the party. Who in that cell:
// - the ground layer first (see cellSlots.ts); a flier in the air layer only when nobody stands on the ground
//   there, and one that takes no slot (a crawler, a harmless one, one playing dead) only when neither layer has
//   anyone;
// - of two side by side, the left-hand member (party index 0, 2) takes the one on the party's left, the
//   right-hand member (1, 3) the one on its right; one alone (or a wide one) is everyone's target.
// A melee weapon (range <= MELEE_RANGE) reaches as many cells as its range: a sword or dagger (1) the front cell,
// from the front row only (index 0, 1); a long one (2: long sword, greatsword, spear, halberd) two cells from the
// front row, or the front cell from the back row, past the crewmate in front. With nobody there it swings at
// the air (and still cools down).
// A missile or a spell flies on along the way the party faces, cell by cell up to the weapon's range, until it
// meets someone (picked the same way, by the shooter's column), a wall, a shut door or a blocking prop.
// Hit or miss is still the chance (accuracy, falloff, cover - see frontHitChance); only the target is chosen.
// Pure: no React, three.js or DOM.
import { weaponAccuracy, type Weapon } from "./combat";
import { slotLayer, slotOffsets, type SlotOccupant, type TypeOf } from "./cellSlots";
import { DIR_VECTOR, leftOf } from "./movement";
import { cellAt, ceilingHeight, floorHeight } from "./mapGeometry";
import { fenceBlocksSight, fenceIndex } from "./fences";
import type { Direction, GameMap, Vec2 } from "./types";

// a weapon reaching no further than this (cells) is a melee one
export const MELEE_RANGE = 2.5;
// how far apart (wall heights) an actor's floor and the party's may be for it to be in reach
export const LEVEL_REACH = 0.5;
// how high above the party's floor a missile flies (wall heights)
export const MISSILE_HEIGHT = 0.5;

export type PartySide = "left" | "right";
export const partySide = (member: number): PartySide => (member % 2 === 0 ? "left" : "right");
export const inBackRow = (member: number): boolean => member >= 2;
export const isMelee = (weapon: Pick<Weapon, "range">): boolean => (weapon.range ?? 1) <= MELEE_RANGE;

export type FrontOccupant = SlotOccupant;

// What stops a swing or a missile passing from one cell into the next, if anything.
export type StopAt = (from: Vec2, to: Vec2) => "wall" | "prop" | null;

export type FrontAttack =
  // someone: `distance` cells away, in `cell`
  | { kind: "actor"; actor: number; distance: number; cell: Vec2 }
  // a wall (a shut door) or a prop between `cell` (the last one it reached) and the next
  | { kind: "blocked"; hit: "wall" | "prop"; distance: number; cell: Vec2 }
  // nobody: a melee swing at the air, or a missile flown its whole range (ending in `cell`)
  | { kind: "nothing"; distance: number; cell: Vec2 }
  // a melee weapon from the back row
  | { kind: "unreachable" };

const same = (a: Vec2, b: Vec2) => a.x === b.x && a.y === b.y;

// The target of a party member among the actors in one cell, or null: nobody (alive, not friendly) there.
export function pickInCell(
  actors: readonly FrontOccupant[],
  typeOf: TypeOf,
  now: number,
  cell: Vec2,
  level: number,
  facing: Direction,
  member: number,
): number | null {
  const here = actors.filter(
    (a) => a.diedAt === null && !a.friendly && !a.inVentUntil && !typeOf(a.type)?.ambient &&
      same(a.cell, cell) && Math.abs(a.y - level) <= LEVEL_REACH,
  );
  if (!here.length) return null;
  const layerOf = (a: FrontOccupant) => (a.playingDead ? null : slotLayer(typeOf(a.type)));
  const group =
    [here.filter((a) => layerOf(a) === "ground"), here.filter((a) => layerOf(a) === "air"), here].find((g) => g.length) ?? here;
  if (group.length === 1) return group[0].id;
  // two side by side: by where they stand across the party's view (its left: + along leftOf(facing))
  const offsets = slotOffsets(group, typeOf, now);
  const left = DIR_VECTOR[leftOf(facing)];
  const toLeft = (a: FrontOccupant) => {
    const o = offsets.get(a.id) ?? { x: 0, y: 0 };
    return o.x * left.x + o.y * left.y;
  };
  const sorted = [...group].sort((p, q) => toLeft(q) - toLeft(p) || p.id - q.id);
  return (partySide(member) === "left" ? sorted[0] : sorted[sorted.length - 1]).id;
}

// A party member's attack: who it goes at, or where it ends.
export function frontAttack(input: {
  actors: readonly FrontOccupant[];
  typeOf: TypeOf;
  now: number;
  here: Vec2;
  // the party's floor (wall heights)
  level: number;
  facing: Direction;
  member: number;
  weapon: Pick<Weapon, "range">;
  stop: StopAt;
}): FrontAttack {
  const { actors, typeOf, now, here, level, facing, member, weapon, stop } = input;
  const melee = isMelee(weapon);
  const range = Math.max(1, Math.floor(weapon.range ?? 1));
  // the back row's melee reach is one cell shorter (the front row stands in the way)
  const reach = melee && inBackRow(member) ? range - 1 : range;
  if (reach < 1) return { kind: "unreachable" };
  const v = DIR_VECTOR[facing];
  let at = here;
  for (let distance = 1; distance <= reach; distance++) {
    const next = { x: here.x + v.x * distance, y: here.y + v.y * distance };
    const blocked = stop(at, next);
    if (blocked) return { kind: "blocked", hit: blocked, distance: distance - 1, cell: at };
    const actor = pickInCell(actors, typeOf, now, next, level, facing, member);
    if (actor !== null) return { kind: "actor", actor, distance, cell: next };
    at = next;
  }
  return { kind: "nothing", distance: reach, cell: at };
}

// The chance a front attack lands: the weapon's accuracy at the distance (falloff), times the share of the
// target not behind cover (1: in plain view). The aiming overlay's sprite-size factor is left out: there's no
// crosshair to sway off a small part.
export function frontHitChance(weapon: Pick<Weapon, "accuracy" | "falloff">, distance: number, cover = 1): number {
  return Math.min(0.97, Math.max(0, Math.min(1, cover)) * weaponAccuracy(weapon as Weapon, Math.max(1, distance)));
}

// What stops a missile (or a swing) from `from` into the next cell `to` on a map: the map's edge or a wall, a
// shut door (`doorShut`), a step up past the missile's height or a ceiling below it, an opaque fence, or a big
// prop closing the cell (`propBlocks`).
export function missileStop(
  map: Pick<GameMap, "width" | "height" | "cells" | "floorHeights" | "ceilingHeights" | "props">,
  from: Vec2,
  to: Vec2,
  height: number,
  doorShut: (from: Vec2, to: Vec2) => boolean,
  propBlocks: (cell: Vec2) => boolean,
): "wall" | "prop" | null {
  if (to.x < 0 || to.y < 0 || to.x >= map.width || to.y >= map.height) return "wall";
  if (cellAt(map, to.x, to.y) === "wall") return "wall";
  if (doorShut(from, to)) return "wall";
  if (height < floorHeight(map, to.x, to.y) || height > ceilingHeight(map, to.x, to.y)) return "wall";
  if (fenceBlocksSight(fenceIndex(map.props), from.x, from.y, to.x, to.y)) return "prop";
  if (propBlocks(to)) return "prop";
  return null;
}

// An attack's look, for the viewport (game time `at`): a missile's trail, or a swing's flash, ending at an actor
// or at a point (cells; `h` in wall heights).
export interface PartyStrike {
  at: number;
  melee: boolean;
  // a spell: the only attack drawn with a light effect (swings and arrows have none)
  spell?: boolean;
  to: { actor: number } | { x: number; y: number; h: number };
}

// where an attack that met no one ends: a swing in the front cell's middle, a missile at the far edge of the
// last cell it reached (against the wall or prop there)
export function strikeEnd(attack: FrontAttack, facing: Direction, melee: boolean, level: number): PartyStrike["to"] | null {
  if (attack.kind === "unreachable") return null;
  if (attack.kind === "actor") return { actor: attack.actor };
  const v = DIR_VECTOR[facing];
  const edge = melee && attack.kind === "nothing" ? 0 : 0.5;
  return { x: attack.cell.x + v.x * edge, y: attack.cell.y + v.y * edge, h: level + MISSILE_HEIGHT };
}
