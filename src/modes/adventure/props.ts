// Clicking a thing: which loose item, written wall or door, or described prop a
// ray hits, how near one must get, what the figure says about it - and which
// props are in the way when walking.

import * as THREE from "three";
import { itemSpot, ITEM_TYPES } from "../../game/items";
import { ceilingHeight, floorHeight } from "../../game/mapGeometry";
import { t } from "../../i18n";
import type { Key } from "../../i18n";
import { DIR_VECTOR } from "../../game/movement";
import { PROP_TYPES, propHeight, propPlacement } from "../../game/props";
import type { Interaction } from "../../game/interactions";
import type { Direction, GameMap, PropSpec, Vec2 } from "../../game/types";

// what is said of a prop with no text of its own (in the editor, a prop's
// "message" event gives it one)
const DESCRIPTIONS: Record<string, Key> = {
  barrel1: "app.modeBarrel",
  pillar1: "app.modePillar",
  pillar2: "app.modePillar",
  torch1: "app.modeTorch",
};

export interface Thing {
  text: string;
  // its footprint (cells)
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  // where to walk to for it
  goal: { x: number; z: number };
  // how long its text stays (the event's own timeout)
  seconds?: number;
  // a loose item to pick up (its index in map.items)
  item?: number;
}

// The map as walking sees it: an invisible wall closes its cell (flat pictures
// not marked "blocks" are passable anyway, see propBoxes).
export function walkMap(map: GameMap): GameMap {
  const props = (map.props ?? []).map((prop): PropSpec => (PROP_TYPES[prop.prop]?.kind === "blocker" ? { ...prop, prop: "fence_block" } : prop));
  return { ...map, props };
}

const message = (interaction: Interaction | undefined) => (interaction?.kind === "message" ? interaction.text : undefined);
const timeout = (interaction: Interaction | undefined) => (interaction?.kind === "message" ? interaction.timeout : undefined);

interface Target {
  thing: Thing;
  box: THREE.Box3;
}

// a wall face or door with something written on it: a thin upright slab on the
// side of its cell (a door: across the cell)
function slab(cell: Vec2, side: Direction | null, bottom: number, top: number, text: string, wallHeight: number, seconds?: number): Target {
  const dir = side ? DIR_VECTOR[side] : { x: 0, y: 0 };
  const x = cell.x + dir.x * 0.5;
  const z = cell.y + dir.y * 0.5;
  const halfX = dir.x ? 0.05 : 0.5;
  const halfZ = dir.y ? 0.05 : 0.5;
  return {
    box: new THREE.Box3(new THREE.Vector3(x - halfX, bottom * wallHeight, z - halfZ), new THREE.Vector3(x + halfX, top * wallHeight, z + halfZ)),
    thing: {
      text,
      seconds,
      minX: side ? x - (dir.x ? 0 : 0.5) : x,
      maxX: side ? x + (dir.x ? 0 : 0.5) : x,
      minZ: side ? z - (dir.y ? 0 : 0.5) : z,
      maxZ: side ? z + (dir.y ? 0 : 0.5) : z,
      goal: { x: cell.x + dir.x * 0.2, z: cell.y + dir.y * 0.2 },
    },
  };
}

// everything that can be clicked (`taken`: the items already picked up)
function targets(map: GameMap, wallHeight: number, taken: ReadonlySet<number>): Target[] {
  const out: Target[] = [];
  (map.items ?? []).forEach((spec, index) => {
    if (taken.has(index)) return;
    const [dx, dz] = itemSpot(spec.offset, index);
    const x = spec.cell.x + dx;
    const z = spec.cell.y + dz;
    const base = (floorHeight(map, spec.cell.x, spec.cell.y) + (spec.elevation ?? 0)) * wallHeight;
    const name = spec.name ?? ITEM_TYPES[spec.item]?.name ?? spec.item;
    out.push({
      box: new THREE.Box3(new THREE.Vector3(x - 0.2, base, z - 0.2), new THREE.Vector3(x + 0.2, base + 0.35 * wallHeight, z + 0.2)),
      thing: { text: t("app.modePickedUp", { name }), minX: x, maxX: x, minZ: z, maxZ: z, goal: { x, z }, item: index },
    });
  });
  for (const prop of map.props ?? []) {
    const type = PROP_TYPES[prop.prop];
    const description = DESCRIPTIONS[prop.prop];
    const text = message(prop.interaction) ?? (description && t(description));
    if (!type || !text) continue;
    const { x, z, reachX, reachZ } = propPlacement(prop);
    const base = (floorHeight(map, prop.cell.x, prop.cell.y) + (prop.elevation ?? 0)) * wallHeight;
    out.push({
      box: new THREE.Box3(
        new THREE.Vector3(x - Math.max(reachX, 0.12), base, z - Math.max(reachZ, 0.12)),
        new THREE.Vector3(x + Math.max(reachX, 0.12), base + propHeight(map, prop) * wallHeight, z + Math.max(reachZ, 0.12)),
      ),
      thing: { text, seconds: timeout(prop.interaction), minX: x - reachX, maxX: x + reachX, minZ: z - reachZ, maxZ: z + reachZ, goal: { x, z } },
    });
  }
  for (const wall of map.wallInteractions ?? []) {
    const text = message(wall.interaction);
    if (!text) continue;
    const { cell, side, part } = wall;
    const floor = floorHeight(map, cell.x, cell.y);
    const ceiling = ceilingHeight(map, cell.x, cell.y);
    const dir = DIR_VECTOR[side];
    const [bottom, top] =
      part === "riser" ? [floor, Math.max(floor + 1, floorHeight(map, cell.x + dir.x, cell.y + dir.y))]
      : part === "header" ? [ceilingHeight(map, cell.x + dir.x, cell.y + dir.y), ceiling]
      : [floor, Math.min(ceiling, floor + 1)];
    out.push(slab(cell, side, bottom, top, text, wallHeight, timeout(wall.interaction)));
  }
  for (const door of map.doors ?? []) {
    const text = message(door.interaction);
    if (!text) continue;
    const floor = floorHeight(map, door.cell.x, door.cell.y);
    out.push(slab(door.cell, null, floor, floor + 1, text, wallHeight, timeout(door.interaction)));
  }
  return out;
}

// the thing the ray hits first, with how far along it
export function thingUnder(map: GameMap, ray: THREE.Ray, wallHeight: number, taken: ReadonlySet<number>): { thing: Thing; distance: number } | null {
  let best: { thing: Thing; distance: number } | null = null;
  const point = new THREE.Vector3();
  for (const { thing, box } of targets(map, wallHeight, taken)) {
    if (!ray.intersectBox(box, point)) continue;
    const distance = point.distanceTo(ray.origin);
    if (!best || distance < best.distance) best = { thing, distance };
  }
  return best;
}

function gapTo(thing: Thing, x: number, z: number) {
  return Math.hypot(x - Math.max(thing.minX, Math.min(x, thing.maxX)), z - Math.max(thing.minZ, Math.min(z, thing.maxZ)));
}

// near enough to look at it
export function withinReach(thing: Thing, x: number, z: number, reach = 0.7): boolean {
  return gapTo(thing, x, z) <= reach;
}

// the nearest thing within reach (for Space)
export function nearestThing(map: GameMap, x: number, z: number, wallHeight: number, taken: ReadonlySet<number>, reach = 0.9): Thing | null {
  let best: Thing | null = null;
  for (const { thing } of targets(map, wallHeight, taken)) {
    if (withinReach(thing, x, z, reach) && (!best || gapTo(thing, x, z) < gapTo(best, x, z))) best = thing;
  }
  return best;
}
