import { poseCell, spotBlocked, yawOf, type DoorState, type FreePose } from "../../game/freeMovement";
import { standingHeight } from "../../game/heights";
import { floorHeight } from "../../game/mapGeometry";
import { DIR_VECTOR } from "../../game/movement";
import type { GameMap } from "../../game/types";
import { findPath, type Point } from "./navigation";

const SPAWN_AHEAD = 4;
const SAMPLE = 1 / 8;

function floorAt(map: GameMap, point: Point): number {
  return floorHeight(map, Math.round(point.x), Math.round(point.z));
}

export function resumeAdventurePose(map: GameMap, pose: FreePose, doors: DoorState): FreePose {
  const fits = (x: number, z: number, y: number) => !spotBlocked(map, x, z, y, doors);
  const surface = standingHeight(map, poseCell(pose), pose.y);
  if (fits(pose.x, pose.z, surface)) {
    return { ...pose, y: surface, fallSpeed: 0 };
  }
  let best = pose;
  let distance = Infinity;
  for (let z = -0.5 + SAMPLE; z < map.height - 0.5; z += SAMPLE) {
    for (let x = -0.5 + SAMPLE; x < map.width - 0.5; x += SAMPLE) {
      const gap = Math.hypot(x - pose.x, z - pose.z);
      if (gap >= distance) continue;
      const y = floorAt(map, { x, z });
      if (!fits(x, z, y)) continue;
      best = { x, y, z, yaw: pose.yaw, fallSpeed: 0 };
      distance = gap;
    }
  }
  return best;
}

export function spawnAdventurePose(map: GameMap, doors: DoorState): FreePose {
  const { cell, facing } = map.start;
  const dir = DIR_VECTOR[facing];
  const start = { x: cell.x, z: cell.y };
  const goal = { x: start.x + dir.x * SPAWN_AHEAD, z: start.z + dir.y * SPAWN_AHEAD };
  const point = findPath(map, start, goal, doors).points.at(-1) ?? start;
  return resumeAdventurePose(map, {
    ...point, y: floorAt(map, point), yaw: yawOf(facing) + Math.PI, fallSpeed: 0,
  }, doors);
}
