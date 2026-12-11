import * as THREE from "three";
import { openingOutline, type FloorOpening } from "./floorOperableGeometry";

// Extend the clipped relief's perimeter straight down, following its actual
// edge heights so the sleeve meets both flat and relief floors.
export function plateSides(surface: THREE.BufferGeometry, opening: FloorOpening, bottom: number, inner: boolean) {
  const outline = openingOutline(opening);
  const p = surface.getAttribute("position");
  const positions: number[] = [];
  const uvs: number[] = [];
  let perimeter = 0;
  const edges = outline.map(([x, y], i) => {
    const [ex, ey] = outline[(i + 1) % outline.length];
    const dx = ex - x, dy = ey - y;
    const length = Math.hypot(dx, dy);
    const edge = { x, y, dx, dy, length, start: perimeter };
    perimeter += length;
    return edge;
  });
  // Unwrap a round cap continuously, at the same scale in both directions.
  const round = opening[2] === "round";
  const uvScale = round ? 1 / Math.max(1, perimeter) : 1;
  const epsilon = 1e-6;
  for (let i = 0; i < p.count; i += 3) {
    const [a, b, c] = [i, i + 1, i + 2];
    const area = (p.getX(b) - p.getX(a)) * (p.getY(c) - p.getY(a)) -
      (p.getY(b) - p.getY(a)) * (p.getX(c) - p.getX(a));
    if (area <= 1e-12) continue;
    for (const [from, to] of [[a, b], [b, c], [c, a]]) {
      const ax = p.getX(from), az = p.getY(from);
      const bx = p.getX(to), bz = p.getY(to);
      if (Math.hypot(ax - bx, az - bz) < epsilon) continue;
      const edge = edges.find(({ x, y, dx, dy, length }) =>
        Math.abs(dx * (az - y) - dy * (ax - x)) < epsilon * length &&
        Math.abs(dx * (bz - y) - dy * (bx - x)) < epsilon * length);
      if (!edge) continue;
      const start = round ? edge.start + Math.max(0, 1 - perimeter) / 2 : (1 - edge.length) / 2;
      const along = (x: number, z: number) =>
        start + ((x - edge.x) * edge.dx + (z - edge.y) * edge.dy) / edge.length;
      const points = [
        [ax, p.getZ(from), -az, along(ax, az)], [ax, bottom, -az, along(ax, az)],
        [bx, p.getZ(to), -bz, along(bx, bz)], [bx, bottom, -bz, along(bx, bz)],
      ];
      for (const index of inner ? [0, 2, 1, 2, 3, 1] : [0, 1, 2, 2, 1, 3]) {
        const [x, y, z, u] = points[index];
        positions.push(x, y, z);
        uvs.push(u * uvScale, (y - bottom) * uvScale);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}
