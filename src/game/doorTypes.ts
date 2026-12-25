export const DOOR_MOTIONS = ["slide", "swing", "rise", "split"] as const;
export type DoorMotion = typeof DOOR_MOTIONS[number];

import { readDoorSounds, type DoorSounds } from "./doorSounds";
import { modelYaw } from "./propModel";

export interface DoorType {
  name: string;
  leaf: string;
  frame: string;
  motion: DoorMotion;
  hinge: "left" | "right";
  swingTo: "front" | "back";
  angle: number;
  // seen from above there is no wall to hide an open leaf that slid or parted: it folds up at the jamb instead
  tuck?: boolean;
  // the samples its doors play (see doorSounds.ts); a placed door's own `sounds` override them
  sounds?: DoorSounds;
  // a GLB standing in for the relief frame (`frame` stays the fallback): a draft ref, the file's name in the
  // revision's folder, or its address
  model?: string;
  // the model turned round its upright axis (degrees; unset: as it was made)
  modelYaw?: number;
  // the model frame's opening the leaf is sized to: width in cells, height as a share of the wall's height
  openingWidth?: number;
  openingHeight?: number;
}

export const DOOR_OPENING = { width: 0.7, height: 0.8, min: 0.2, max: 0.95 };
const opening = (value: unknown, fallback: number) => typeof value === "number" && Number.isFinite(value)
  ? Math.max(DOOR_OPENING.min, Math.min(DOOR_OPENING.max, value)) : fallback;

export const isDoorTypeId = (id: string) =>
  /^(scifi|fantasy)_door_[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);

export function readDoorType(raw: unknown): DoorType | undefined {
  if (!raw || typeof raw !== "object") return;
  const value = raw as Partial<DoorType>;
  if (typeof value.name !== "string" || typeof value.leaf !== "string" || typeof value.frame !== "string" ||
      !/^[a-z0-9_-]+$/i.test(value.leaf) || !/^[a-z0-9_-]+$/i.test(value.frame) ||
      !value.motion || !DOOR_MOTIONS.includes(value.motion)) return;
  const sounds = readDoorSounds(value.sounds);
  return {
    name: value.name.slice(0, 100),
    leaf: value.leaf,
    frame: value.frame,
    motion: value.motion,
    hinge: value.hinge === "right" ? "right" : "left",
    swingTo: value.swingTo === "back" ? "back" : "front",
    angle: Number.isFinite(value.angle) ? Math.max(45, Math.min(140, value.angle ?? 90)) : 90,
    ...(value.tuck === true ? { tuck: true } : {}),
    ...(sounds ? { sounds } : {}),
    ...(typeof value.model === "string" && value.model && value.model.length <= 500 ? {
      model: value.model,
      ...(modelYaw(value.modelYaw) ? { modelYaw: modelYaw(value.modelYaw) } : {}),
      openingWidth: opening(value.openingWidth, DOOR_OPENING.width),
      openingHeight: opening(value.openingHeight, DOOR_OPENING.height),
    } : {}),
  };
}

// Door-local coordinates: +Z faces the front, and +X is to the viewer's
// right when they look at the door from that side.
export function doorLeafMotion(type: Pick<DoorType, "motion" | "hinge" | "swingTo" | "angle" | "tuck">, width: number, height: number, centerX: number, half: -1 | 1 = 1) {
  const folded = 0.04;
  if (type.motion === "split") {
    const closedX = centerX + half * width / 4;
    if (type.tuck) return { closedX, openX: closedX + half * width / 4 * (1 - folded), openY: 0, openYaw: 0, openScale: folded };
    return { closedX, openX: closedX + half * width / 2, openY: 0, openYaw: 0 };
  }
  if (type.motion === "slide" && type.tuck) return { closedX: 0, openX: (centerX + width / 2) * (1 - folded), openY: 0, openYaw: 0, openScale: folded };
  if (type.motion === "slide") return { closedX: 0, openX: width, openY: 0, openYaw: 0 };
  if (type.motion === "rise") return { closedX: 0, openX: 0, openY: height, openYaw: 0 };
  const side = type.hinge === "left" ? -1 : 1;
  const closedX = centerX + side * width / 2;
  const direction = type.swingTo === "front" ? 1 : -1;
  return { closedX, openX: closedX, openY: 0, openYaw: side * direction * type.angle * Math.PI / 180 };
}
