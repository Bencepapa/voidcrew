// Finds the doorway in a frame model: looked at from the front, the empty part in its middle with something on both
// sides of it. Pure; the model comes as triangles already standing in the cell (see editor/doorModelFit.ts).

const GRID = 96;

export interface DoorOpening {
  /** in cells */
  width: number;
  /** share of the wall's height */
  height: number;
}

/** `triangles`: 9 numbers each (x, y, z of 3 corners), x from -0.5 to 0.5 across the cell, y from the floor up. */
export function findDoorOpening(triangles: ArrayLike<number>, wallHeight: number): DoorOpening | undefined {
  const covered = new Uint8Array(GRID * GRID);
  const toX = (x: number) => (x + 0.5) * GRID - 0.5, toY = (y: number) => (y / wallHeight) * GRID - 0.5;
  for (let i = 0; i + 8 < triangles.length; i += 9) {
    const ax = toX(triangles[i]), ay = toY(triangles[i + 1]), bx = toX(triangles[i + 3]), by = toY(triangles[i + 4]),
      cx = toX(triangles[i + 6]), cy = toY(triangles[i + 7]);
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-9) continue;
    const x1 = Math.min(GRID - 1, Math.floor(Math.max(ax, bx, cx))), y1 = Math.min(GRID - 1, Math.floor(Math.max(ay, by, cy)));
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= y1; y++) {
      for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= x1; x++) {
        const u = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area;
        const v = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area;
        if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) covered[y * GRID + x] = 1;
      }
    }
  }
  const filled = (x: number, y: number) => covered[y * GRID + x] === 1;
  // the free stretch of a row round the middle; none if the middle is filled or it runs out at a side
  const spanAt = (y: number): number | undefined => {
    const middle = GRID / 2;
    if (filled(middle, y)) return;
    let from = middle, to = middle;
    while (from >= 0 && !filled(from, y)) from--;
    while (to < GRID && !filled(to, y)) to++;
    return from < 0 || to >= GRID ? undefined : Math.min(middle - from, to - middle) * 2 - 1;
  };
  // up from the first free row (over a doorstep, if it has one)
  let bottom = 0;
  while (bottom < GRID * 0.3 && spanAt(bottom) === undefined) bottom++;
  const spans: number[] = [];
  let top = bottom;
  for (let span = spanAt(top); span !== undefined; span = top < GRID ? spanAt(top) : undefined) {
    spans.push(span);
    top++;
  }
  if (!spans.length) return;
  // (the usual width: a foot or an arch narrows it only at its ends)
  const width = [...spans].sort((a, b) => a - b)[Math.floor(spans.length / 2)] / GRID;
  const height = top / GRID;
  return width >= 0.15 && height >= 0.3 ? { width, height } : undefined;
}
