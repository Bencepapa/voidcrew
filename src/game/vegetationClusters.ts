// Vegetation clusters (see concept/vegetation-impostor-lod-plan.md): the
// neighbouring cells holding billboard plants (trees, bushes, grass - "billboard"
// and "cross" props, the shared ones too) flood-filled into groups of at most
// 3x3 cells. Far away each group is drawn as one baked picture (see
// render/viewport/vegetationImpostors.ts) instead of its many billboards.
// Pure: no three.js, no map module.
import type { PropType } from "./props";
import type { PropSpec } from "./types";

export interface VegetationCluster {
  // stable for the same props (the first cell's key, "x,y")
  id: string;
  cells: { x: number; y: number }[];
  // the middle of the cells' box, in cell units (a cell's centre is at its x, y)
  centre: { x: number; y: number };
  // indices into the map's props
  props: number[];
}

export const CLUSTER_MAX_CELLS = 3;

// a prop the impostor can stand in for: a cutout plant that doesn't shine by
// itself and isn't raised onto something
export function isVegetationProp(spec: PropSpec, type: PropType | undefined): boolean {
  if (!type || (type.kind !== "billboard" && type.kind !== "cross")) return false;
  if (type.glow || type.sceneOnly || type.elevation) return false;
  return !spec.elevation;
}

export function findVegetationClusters(
  props: readonly PropSpec[],
  typeOf: (id: string) => PropType | undefined,
  options: { maxCells?: number; minProps?: number } = {},
): VegetationCluster[] {
  const maxCells = Math.max(1, options.maxCells ?? CLUSTER_MAX_CELLS);
  const minProps = options.minProps ?? 1;
  const byCell = new Map<string, { x: number; y: number; props: number[] }>();
  props.forEach((spec, index) => {
    if (!isVegetationProp(spec, typeOf(spec.prop))) return;
    const key = `${spec.cell.x},${spec.cell.y}`;
    let cell = byCell.get(key);
    if (!cell) byCell.set(key, (cell = { x: spec.cell.x, y: spec.cell.y, props: [] }));
    cell.props.push(index);
  });
  // row by row, so the same map always clusters the same way
  const order = [...byCell.values()].sort((a, b) => a.y - b.y || a.x - b.x);
  const taken = new Set<string>();
  const clusters: VegetationCluster[] = [];
  for (const start of order) {
    const startKey = `${start.x},${start.y}`;
    if (taken.has(startKey)) continue;
    taken.add(startKey);
    const cells = [start];
    let minX = start.x, maxX = start.x, minY = start.y, maxY = start.y;
    for (let i = 0; i < cells.length; i++) {
      const { x, y } = cells[i];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const key = `${x + dx},${y + dy}`;
          const next = byCell.get(key);
          if (!next || taken.has(key)) continue;
          const nx0 = Math.min(minX, next.x), nx1 = Math.max(maxX, next.x);
          const ny0 = Math.min(minY, next.y), ny1 = Math.max(maxY, next.y);
          // (the cap: the cluster's box stays within maxCells on each side)
          if (nx1 - nx0 >= maxCells || ny1 - ny0 >= maxCells) continue;
          minX = nx0; maxX = nx1; minY = ny0; maxY = ny1;
          taken.add(key);
          cells.push(next);
        }
      }
    }
    const indices = cells.flatMap((c) => c.props).sort((a, b) => a - b);
    if (indices.length < minProps) continue;
    clusters.push({
      id: startKey,
      cells: cells.map(({ x, y }) => ({ x, y })).sort((a, b) => a.y - b.y || a.x - b.x),
      centre: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
      props: indices,
    });
  }
  return clusters;
}
