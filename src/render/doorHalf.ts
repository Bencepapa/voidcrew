import { windowU, type ReliefUvWindow } from "./reliefUvWindow";

export type DoorHalf = -1 | 1;
export const DOOR_HALVES = [-1, 1] as const;

// Each side reads left-to-right as seen from that side of the door.
export function doorFaceHalf(leaf: DoorHalf, face: DoorHalf): DoorHalf {
  return leaf === face ? 1 : -1;
}

export function doorHalfColumns(half: DoorHalf, width: number) {
  const window: ReliefUvWindow = half === -1 ? [0, 0.5] : [0.5, 1];
  const middle = Math.ceil(width / 2);
  const first = half === -1 ? 0 : Math.min(middle, width - 1);
  const end = half === -1 ? middle : width;
  const localU = (u: number) => (u * width - first) / (end - first);
  return { first, end, localU, materialU: (u: number) => windowU(window, localU(u)) };
}
