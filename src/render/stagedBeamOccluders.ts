import { floorHeight } from "../game/mapGeometry";
import type { PropSpec } from "../game/types";
import type { bakedStageProps } from "../game/story/sceneStage";
import type { ObjectMove } from "../game/story/storyScene";
import type { LightBakeMap, Occluder } from "./bakeOcclusion";
import type { PropType } from "../game/props";

type Facing = readonly [x: number, z: number];
type Stage = ReturnType<typeof bakedStageProps>;

export function moveBeamBox(box: Occluder, baseY: number, wallHeight: number, [fx, fz]: Facing, move: ObjectMove): Occluder {
  const turn = move.turn * Math.PI / 180, tilt = move.tilt * Math.PI / 180;
  const cosTurn = Math.cos(turn), sinTurn = Math.sin(turn), cosTilt = Math.cos(tilt), sinTilt = Math.sin(tilt);
  const centerX = (box.minX + box.maxX) / 2, centerZ = (box.minZ + box.maxZ) / 2;
  const originX = centerX + fx * move.forward - fz * move.side;
  const originZ = centerZ + fz * move.forward + fx * move.side;
  const bounds = (top: number) => {
    let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (const x of [box.minX - centerX, box.maxX - centerX]) {
      for (const z of [box.minZ - centerZ, box.maxZ - centerZ]) {
        const tx = x * cosTurn - z * sinTurn, tz = x * sinTurn + z * cosTurn;
        const along = fx * tx + fz * tz, across = fx * tz - fz * tx;
        for (const y of [box.minY, top]) {
          const dy = (y - baseY) * wallHeight;
          const rotatedAcross = across * cosTilt + dy * sinTilt;
          const rx = originX + fx * along - fz * rotatedAcross;
          const rz = originZ + fz * along + fx * rotatedAcross;
          const ry = baseY + move.h + (dy * cosTilt - across * sinTilt) / wallHeight;
          minX = Math.min(minX, rx); maxX = Math.max(maxX, rx);
          minY = Math.min(minY, ry); maxY = Math.max(maxY, ry);
          minZ = Math.min(minZ, rz); maxZ = Math.max(maxZ, rz);
        }
      }
    }
    return { minX, maxX, minY, maxY, minZ, maxZ };
  };
  const moved = bounds(box.maxY);
  const sky = box.skyMaxY !== undefined && box.skyMaxY !== box.maxY ? bounds(box.skyMaxY) : moved;
  return {
    ...moved,
    // Both rays use the same horizontal bounds, including any taller sky hull.
    minX: Math.min(moved.minX, sky.minX), maxX: Math.max(moved.maxX, sky.maxX),
    minZ: Math.min(moved.minZ, sky.minZ), maxZ: Math.max(moved.maxZ, sky.maxZ),
    skyOnly: box.skyOnly, skyMaxY: sky.maxY,
  };
}

export function stagedBeamOccluders(map: LightBakeMap, stage: Stage, facing: Facing, wallHeight: number) {
  const props = map.props ?? [];
  const indexOf = (target: string) => {
    const byId = props.findIndex((prop) => prop.id === target);
    return byId >= 0 ? byId : props.findIndex((prop) => prop.prop === target);
  };
  const hidden = new Set([...stage.hidden].map(indexOf).filter((index) => index >= 0));
  const moved = new Map<number, ObjectMove>();
  for (const [target, pose] of stage.poses) {
    const index = indexOf(target);
    if (index >= 0 && !hidden.has(index) && Object.values(pose).some((value) => value !== 0)) moved.set(index, pose);
  }
  const key = [stage.staged, [...hidden], [...moved], moved.size ? facing : undefined];
  return {
    key,
    propBox(box: Occluder, spec: PropSpec, type: PropType, index: number) {
      if (hidden.has(index) || (type.sceneOnly && !stage.staged)) return undefined;
      const move = moved.get(index);
      if (!move) return box;
      const base = floorHeight(map, spec.cell.x, spec.cell.y) + (spec.elevation ?? 0);
      return moveBeamBox(box, base, wallHeight, facing, move);
    },
  };
}
