type Point = { x: number; y: number; z: number };
type Plane = { normal: Point; constant: number };

export function receiverBoundsInFrustum({ min, max }: { min: Point; max: Point }, planes: readonly Plane[]) {
  for (const { normal, constant } of planes) {
    const x = normal.x >= 0 ? max.x : min.x;
    const y = normal.y >= 0 ? max.y : min.y;
    const z = normal.z >= 0 ? max.z : min.z;
    if (normal.x * x + normal.y * y + normal.z * z + constant < 0) return false;
  }
  return true;
}

export function receiverCellInSight(cell: string, sightCells: ReadonlySet<string>) {
  return sightCells.has(cell);
}
