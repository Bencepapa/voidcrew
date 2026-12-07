export const DOOR_MOTIONS = ["slide", "swing", "rise", "split"] as const;
export type DoorMotion = typeof DOOR_MOTIONS[number];

import { readDoorSounds, type DoorSounds } from "./doorSounds";

export interface DoorType {
  name: string;
  leaf: string;
  frame: string;
  motion: DoorMotion;
  hinge: "left" | "right";
  swingTo: "front" | "back";
  angle: number;
  // the samples its doors play (see doorSounds.ts); a placed door's own `sounds` override them
  sounds?: DoorSounds;
}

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
    ...(sounds ? { sounds } : {}),
  };
}

// Door-local coordinates: +Z faces the front, and +X is to the viewer's
// right when they look at the door from that side.
export function doorLeafMotion(type: Pick<DoorType, "motion" | "hinge" | "swingTo" | "angle">, width: number, height: number, centerX: number, half: -1 | 1 = 1) {
  if (type.motion === "split") {
    const closedX = centerX + half * width / 4;
    return { closedX, openX: closedX + half * width / 2, openY: 0, openYaw: 0 };
  }
  if (type.motion === "slide") return { closedX: 0, openX: width, openY: 0, openYaw: 0 };
  if (type.motion === "rise") return { closedX: 0, openX: 0, openY: height, openYaw: 0 };
  const side = type.hinge === "left" ? -1 : 1;
  const closedX = centerX + side * width / 2;
  const direction = type.swingTo === "front" ? 1 : -1;
  return { closedX, openX: closedX, openY: 0, openYaw: side * direction * type.angle * Math.PI / 180 };
}
