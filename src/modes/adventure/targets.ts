// Walking up to something the main game works (an NPC, a door, a lever): where
// to stand, whether one got there, and the closed door in front of the figure.

import type { GameMap, Vec2 } from "../../game/types";
import type { PickedTarget } from "../../render/viewport/externalView";
import type { Point } from "./navigation";

// how far from the thing the figure stops
const STAND = 0.6;
const REACH = 1.1;

export function standOff(point: Point, from: Point, gap = STAND): Point {
  const away = Math.hypot(from.x - point.x, from.z - point.z);
  if (away <= gap) return { x: from.x, z: from.z };
  return { x: point.x + ((from.x - point.x) / away) * gap, z: point.z + ((from.z - point.z) / away) * gap };
}

export function targetReached(target: PickedTarget, x: number, z: number): boolean {
  // (a door: by its cell, whichever part of the leaf was clicked)
  const point = target.door ? { x: target.door.x, z: target.door.y } : target.point;
  return Math.hypot(x - point.x, z - point.z) <= REACH;
}

// the closed door of the neighbouring cell the figure faces (yaw 0: north)
export function doorAhead(map: GameMap, pose: { x: number; z: number; yaw: number }, openDoors: ReadonlySet<string>): Vec2 | null {
  const cell = {
    x: Math.round(pose.x) + Math.round(Math.sin(pose.yaw)),
    y: Math.round(pose.z) - Math.round(Math.cos(pose.yaw)),
  };
  const door = map.doors?.find((d) => d.cell.x === cell.x && d.cell.y === cell.y);
  return door && !openDoors.has(`${cell.x},${cell.y}`) ? door.cell : null;
}
