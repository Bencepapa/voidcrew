// Clicking a thing: which prop a ray hits, how near one must get, and what
// the figure says about it.

import * as THREE from "three";
import { PROP_TYPES, propHeight, propPlacement } from "../../game/props";
import type { GameMap } from "../../game/types";

// what is said of a prop with no text of its own (in the editor, a prop's
// "message" event gives it one)
const DESCRIPTIONS: Record<string, string> = {
  barrel1: "Egy teli hordó.",
  pillar1: "Egy kőoszlop.",
  pillar2: "Egy kőoszlop.",
  torch1: "Egy fali fáklya.",
};

export interface Thing {
  text: string;
  // its footprint (cells)
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

// the prop the ray hits first, with how far along it
export function thingUnder(map: GameMap, ray: THREE.Ray, wallHeight: number): { thing: Thing; distance: number } | null {
  let best: { thing: Thing; distance: number } | null = null;
  const box = new THREE.Box3();
  const point = new THREE.Vector3();
  for (const prop of map.props ?? []) {
    const type = PROP_TYPES[prop.prop];
    if (!type || type.kind === "roof" || type.kind === "fence" || type.kind === "puddle" || type.kind === "blocker") continue;
    const { x, z, reachX, reachZ } = propPlacement(prop);
    const base = (prop.elevation ?? 0) * wallHeight;
    box.min.set(x - Math.max(reachX, 0.12), base, z - Math.max(reachZ, 0.12));
    box.max.set(x + Math.max(reachX, 0.12), base + propHeight(map, prop) * wallHeight, z + Math.max(reachZ, 0.12));
    if (!ray.intersectBox(box, point)) continue;
    const distance = point.distanceTo(ray.origin);
    if (best && best.distance <= distance) continue;
    const text = prop.interaction?.kind === "message" ? prop.interaction.text : DESCRIPTIONS[prop.prop] ?? type.name ?? prop.prop;
    best = { thing: { text, minX: x - reachX, maxX: x + reachX, minZ: z - reachZ, maxZ: z + reachZ }, distance };
  }
  return best;
}

// near enough to look at it
export function withinReach(thing: Thing, x: number, z: number, reach = 0.7): boolean {
  const dx = x - Math.max(thing.minX, Math.min(x, thing.maxX));
  const dz = z - Math.max(thing.minZ, Math.min(z, thing.maxZ));
  return Math.hypot(dx, dz) <= reach;
}