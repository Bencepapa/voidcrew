import { Mesh, type BufferGeometry, type Material, type Object3D } from "three";
import type { WallKit } from "./walls";

// Synthetic meshes of the same kind and material share a Three program if
// their geometry flags agree. Keep unusual morph geometries by identity.
export function createWarmupMeshSet() {
  const seen = new Map<Material, Set<number | string>>();
  return (material: Material, geometry: BufferGeometry) => {
    let keys = seen.get(material);
    if (!keys) seen.set(material, keys = new Set());
    const { position, normal, tangent, color } = geometry.attributes;
    const key = Object.keys(geometry.morphAttributes).length ? geometry.id
      : `${!!position}|${!!normal}|${!!tangent}|${color?.itemSize === 4}`;
    if (keys.has(key)) return false;
    keys.add(key);
    return true;
  };
}

// Ceiling fixtures can switch to a different material after a light toggle.
export function* ceilingWarmupMeshes(
  tiles: Iterable<{ cell: string; obj: Object3D; kit: WallKit }>, litCells: ReadonlySet<string>,
) {
  const add = createWarmupMeshSet();
  for (const { cell, obj, kit } of tiles) {
    const { litMat } = kit;
    if (!litMat || !litCells.has(cell)) continue;
    const variants: Mesh[] = [];
    obj.traverse(child => {
      if (!(child instanceof Mesh)) return;
      for (const material of [kit.wallMat, litMat]) {
        if (add(material, child.geometry)) variants.push(new Mesh(child.geometry, material));
      }
    });
    yield* variants;
  }
}
