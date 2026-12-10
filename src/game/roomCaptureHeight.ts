export const ROOM_CAPTURE_HEIGHTS = ["middle", "lowSky", "low"] as const;
export type RoomCaptureHeight = (typeof ROOM_CAPTURE_HEIGHTS)[number];

export function readRoomCaptureHeight(value: unknown): RoomCaptureHeight | undefined {
  return ROOM_CAPTURE_HEIGHTS.find(mode => mode === value);
}
