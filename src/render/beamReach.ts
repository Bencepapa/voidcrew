import { cellAt, ceilingHeight, floorHeight } from "../game/mapGeometry";
import type { GameMap } from "../game/types";
import type { Occluder, Occluders } from "./bakeOcclusion";

type Vec = [number, number, number];
export type BeamReachMap = Pick<GameMap, "cells" | "floorHeights" | "ceilingHeights" | "width" | "height">;

function boxEntry(box: Occluder, x: number, y: number, z: number, ix: number, iy: number, iz: number, enter: number, exit: number) {
  // Intersect the ray's span in this cell with the box on each axis.
  if (ix === Infinity) {
    if (x <= box.minX || x >= box.maxX) return Infinity;
  } else {
    enter = Math.max(enter, ((ix > 0 ? box.minX : box.maxX) - x) * ix);
    exit = Math.min(exit, ((ix > 0 ? box.maxX : box.minX) - x) * ix);
  }
  if (iy === Infinity) {
    if (y <= box.minY || y >= box.maxY) return Infinity;
  } else {
    enter = Math.max(enter, ((iy > 0 ? box.minY : box.maxY) - y) * iy);
    exit = Math.min(exit, ((iy > 0 ? box.maxY : box.minY) - y) * iy);
  }
  if (iz === Infinity) {
    if (z <= box.minZ || z >= box.maxZ) return Infinity;
  } else {
    enter = Math.max(enter, ((iz > 0 ? box.minZ : box.maxZ) - z) * iz);
    exit = Math.min(exit, ((iz > 0 ? box.maxZ : box.minZ) - z) * iz);
  }
  return enter < exit ? enter : Infinity;
}

// Bound the rays as a group before tracing individual texels. If a box can
// contain the whole cross-section at once, no ray can reach beyond that point.
export function beamRange(map: BeamReachMap, occluders: Occluders, wallHeight: number, a: Vec, b: Vec, [dx, worldDY, dz]: Vec, limit: number, near: number) {
  const dy = worldDY / wallHeight;
  const ix = dx ? 1 / dx : Infinity, iy = dy ? 1 / dy : Infinity, iz = dz ? 1 / dz : Infinity;
  const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]) / wallHeight, z = Math.min(a[2], b[2]);
  const spanX = Math.abs(b[0] - a[0]), spanY = Math.abs(b[1] - a[1]) / wallHeight, spanZ = Math.abs(b[2] - a[2]);
  const x0 = Math.max(0, Math.round(x + Math.min(0, dx * limit)));
  const x1 = Math.min(map.width - 1, Math.round(x + spanX + Math.max(0, dx * limit)));
  const z0 = Math.max(0, Math.round(z + Math.min(0, dz * limit)));
  const z1 = Math.min(map.height - 1, Math.round(z + spanZ + Math.max(0, dz * limit)));
  const nearX = dx * near, nearY = dy * near, nearZ = dz * near;
  let lowX = Infinity, lowY = Infinity, lowZ = Infinity, highX = -Infinity, highY = -Infinity, highZ = -Infinity;
  let cap = limit;
  for (let cz = z0; cz <= z1; cz++) {
    for (let cx = x0; cx <= x1; cx++) {
      const boxes = occluders.cells[cz * occluders.width + cx];
      if (!boxes) continue;
      for (const box of boxes) {
        if (box.skyOnly) continue;
        const minX = box.minX - Math.max(0, nearX), maxX = box.maxX - Math.min(0, nearX);
        const minY = box.minY - Math.max(0, nearY), maxY = box.maxY - Math.min(0, nearY);
        const minZ = box.minZ - Math.max(0, nearZ), maxZ = box.maxZ - Math.min(0, nearZ);
        if (maxX >= x && minX <= x + spanX && maxY >= y && minY <= y + spanY && maxZ >= z && minZ <= z + spanZ) {
          lowX = Math.min(lowX, minX); highX = Math.max(highX, maxX);
          lowY = Math.min(lowY, minY); highY = Math.max(highY, maxY);
          lowZ = Math.min(lowZ, minZ); highZ = Math.max(highZ, maxZ);
        }
        if (box.maxX - box.minX <= spanX || box.maxY - box.minY <= spanY || box.maxZ - box.minZ <= spanZ) continue;
        const common = boxEntry({
          minX: box.minX, maxX: box.maxX - spanX,
          minY: box.minY, maxY: box.maxY - spanY,
          minZ: box.minZ, maxZ: box.maxZ - spanZ,
        }, x, y, z, ix, iy, iz, 0, cap);
        cap = Math.min(cap, common);
      }
    }
  }
  return {
    canBlockNear: lowX !== Infinity,
    cap: Math.max(cap, near + 1e-6),
    mayBlock(x: number, worldY: number, z: number) {
      return x >= lowX && x <= highX && worldY >= lowY * wallHeight && worldY <= highY * wallHeight && z >= lowZ && z <= highZ;
    },
  };
}

// Walk only the crossed cells. Exact cell and box intervals catch thin panels
// and keep the work proportional to the number of cells, even for long shafts.
export function createBeamReach(map: BeamReachMap, occluders: Occluders, wallHeight: number, [dx, worldDY, dz]: Vec) {
  const dy = worldDY / wallHeight;
  const ix = dx ? 1 / dx : Infinity, iy = dy ? 1 / dy : Infinity, iz = dz ? 1 / dz : Infinity;
  const stepX = dx < 0 ? -1 : 1, stepZ = dz < 0 ? -1 : 1;
  const strideX = Math.abs(ix), strideZ = Math.abs(iz);

  // A near blocker cuts out a hole texel (-1). Structural stops always shorten the ray.
  return (x: number, worldY: number, z: number, limit: number, near = -1): number => {
    const y = worldY / wallHeight;
    let cx = Math.round(x), cz = Math.round(z);
    let nextX = dx ? (cx + stepX * 0.5 - x) * ix : Infinity;
    let nextZ = dz ? (cz + stepZ * 0.5 - z) * iz : Infinity;
    let enter = 0;
    while (enter < limit) {
      const cell = cellAt(map, cx, cz);
      if (cell === undefined || cell === "wall") return enter;
      const floor = floorHeight(map, cx, cz) - 0.02, ceiling = ceilingHeight(map, cx, cz) + 0.02;
      const at = y + dy * enter;
      if (at < floor || at > ceiling) return enter;
      const edge = Math.min(nextX, nextZ, limit);
      const surface = dy ? ((dy < 0 ? floor : ceiling) - y) * iy : Infinity;
      const end = Math.min(edge, surface);
      let stop = Infinity;
      const boxes = occluders.cells[cz * occluders.width + cx];
      if (boxes) {
        for (const box of boxes) {
          if (box.skyOnly) continue;
          stop = Math.min(stop, boxEntry(box, x, y, z, ix, iy, iz, enter, Math.min(end, stop)));
          if (stop <= near) return -1;
        }
      }
      if (stop < Infinity) return stop;
      if (end < edge) return end;
      if (nextX === edge) { cx += stepX; nextX += strideX; }
      if (nextZ === edge) { cz += stepZ; nextZ += strideZ; }
      enter = edge;
    }
    return limit;
  };
}
