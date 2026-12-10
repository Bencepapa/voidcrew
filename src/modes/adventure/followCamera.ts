// A camera that stands still and only turns when the player nears the edge of
// the picture. Headings are radians clockwise from north.

export function bearingOf(from: { x: number; z: number }, to: { x: number; z: number }): number {
  return Math.atan2(to.x - from.x, -(to.z - from.z));
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

// The heading to turn toward, so that something at `bearing` is no further
// across the picture than `deadZone` (0..1 of half the width). Inside that
// band the camera stays as it is.
export function followYaw(yaw: number, bearing: number, halfFovTan: number, deadZone: number): number {
  const edge = Math.atan(deadZone * halfFovTan);
  const off = wrap(bearing - yaw);
  if (off > edge) return yaw + off - edge;
  if (off < -edge) return yaw + off + edge;
  return yaw;
}
