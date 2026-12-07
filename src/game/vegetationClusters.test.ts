// Run: npx tsx src/game/vegetationClusters.test.ts
import assert from "node:assert/strict";
import type { PropType } from "./props";
import type { PropSpec } from "./types";
import { findVegetationClusters, isVegetationProp } from "./vegetationClusters";

const TYPES: Record<string, PropType> = {
  tree: { kind: "cross", texture: "t", size: [1, 1, 1] },
  bush: { kind: "billboard", texture: "b", size: [0.7, 0.5, 0.3] },
  lantern: { kind: "billboard", texture: "l", size: [0.2, 0.2, 0.1], glow: 4 },
  crate: { kind: "box", texture: "c", size: [1, 1, 1] } as unknown as PropType,
};
const typeOf = (id: string) => TYPES[id];
const prop = (name: string, x: number, y: number, extra: Partial<PropSpec> = {}): PropSpec =>
  ({ prop: name, cell: { x, y }, at: "C", ...extra }) as PropSpec;

// which props count
assert.equal(isVegetationProp(prop("tree", 0, 0), TYPES.tree), true);
assert.equal(isVegetationProp(prop("bush", 0, 0), TYPES.bush), true);
assert.equal(isVegetationProp(prop("lantern", 0, 0), TYPES.lantern), false);
assert.equal(isVegetationProp(prop("crate", 0, 0), TYPES.crate), false);
assert.equal(isVegetationProp(prop("bush", 0, 0, { elevation: 0.5 }), TYPES.bush), false);
assert.equal(isVegetationProp(prop("nope", 0, 0), undefined), false);

// nothing: no clusters
assert.deepEqual(findVegetationClusters([], typeOf), []);

// one cell with three props: one cluster, centred on the cell
{
  const clusters = findVegetationClusters([prop("tree", 2, 3), prop("bush", 2, 3), prop("crate", 2, 3), prop("bush", 2, 3)], typeOf);
  assert.equal(clusters.length, 1);
  assert.deepEqual(clusters[0], { id: "2,3", cells: [{ x: 2, y: 3 }], centre: { x: 2, y: 3 }, props: [0, 1, 3] });
}

// neighbours (diagonals too) join; a gap splits
{
  const clusters = findVegetationClusters([prop("tree", 0, 0), prop("bush", 1, 1), prop("bush", 5, 0)], typeOf);
  assert.equal(clusters.length, 2);
  assert.deepEqual(clusters[0].cells, [{ x: 0, y: 0 }, { x: 1, y: 1 }]);
  assert.deepEqual(clusters[0].centre, { x: 0.5, y: 0.5 });
  assert.deepEqual(clusters[0].props, [0, 1]);
  assert.deepEqual(clusters[1].props, [2]);
}

// a 5x5 forest: capped at 3x3, every prop in exactly one cluster
{
  const forest: PropSpec[] = [];
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) forest.push(prop("tree", x, y));
  const clusters = findVegetationClusters(forest, typeOf);
  for (const c of clusters) {
    const xs = c.cells.map((p) => p.x), ys = c.cells.map((p) => p.y);
    assert.ok(Math.max(...xs) - Math.min(...xs) < 3 && Math.max(...ys) - Math.min(...ys) < 3, `cluster ${c.id} too big`);
  }
  const all = clusters.flatMap((c) => c.props).sort((a, b) => a - b);
  assert.deepEqual(all, forest.map((_, i) => i));
  assert.equal(clusters[0].cells.length, 9);
  // deterministic
  assert.deepEqual(findVegetationClusters(forest, typeOf), clusters);
}

// minProps drops small clusters; maxCells 1 keeps each cell alone
{
  const props = [prop("tree", 0, 0), prop("bush", 0, 0), prop("bush", 4, 4)];
  assert.deepEqual(findVegetationClusters(props, typeOf, { minProps: 2 }).map((c) => c.id), ["0,0"]);
  assert.equal(findVegetationClusters([prop("tree", 0, 0), prop("tree", 1, 0)], typeOf, { maxCells: 1 }).length, 2);
}

console.log("vegetationClusters: ok");
