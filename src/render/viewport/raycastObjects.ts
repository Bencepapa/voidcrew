import * as THREE from "three";

export const drawnChain = (obj: THREE.Object3D | null) => {
  for (let o = obj; o; o = o.parent) if (!o.visible) return false;
  return true;
};

// Skip hidden branches before their meshes run intersection tests.
export function raycastDrawn(ray: THREE.Raycaster, objects: THREE.Object3D[]) {
  const hits: THREE.Intersection[] = [];
  function visit(object: THREE.Object3D) {
    if (!object.visible) return;
    if (object.layers.test(ray.layers)) {
      const propagate: unknown = object.raycast(ray, hits);
      // Custom raycast methods may stop Three.js from descending into children.
      if (propagate === false) return;
    }
    for (const child of object.children) visit(child);
  }
  for (const object of objects) if (drawnChain(object)) visit(object);
  // A custom raycast can return a hit on a different object, such as an LOD mesh.
  return hits.filter(hit => drawnChain(hit.object)).sort((a, b) => a.distance - b.distance);
}

export const seeThrough = (obj: THREE.Object3D) => {
  const mat = (obj as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
  const first = Array.isArray(mat) ? mat[0] : mat;
  return !!first && first.transparent && !first.depthWrite;
};
export const isItemObject = (obj: THREE.Object3D) => {
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) if (o.userData.itemIndex !== undefined) return true;
  return false;
};

export function passesEditTransparency(obj: THREE.Object3D, allowItems: boolean, allowProps: boolean, allowDecals = false) {
  return !seeThrough(obj) || (allowItems && isItemObject(obj)) || (allowProps && obj.userData.pickTransparentProp === true) || (allowDecals && obj.userData.decalIndex !== undefined);
}
export const isProp = (obj: THREE.Object3D) => {
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) if (o.userData.prop) return true;
  return false;
};

const FAINT = 0.35;
/** A prop so see-through that what is behind it is looked at, not it (a cobweb, a haze). */
export const isFaintProp = (obj: THREE.Object3D) => {
  const { material } = obj as THREE.Mesh;
  return obj.userData.pickTransparentProp === true && !!material && (Array.isArray(material) ? material[0] : material).opacity < FAINT;
};

/** What a click means: a faint prop in front gives way to a thing behind it, but not to the bare wall or floor. */
export function pastFaintProps<T extends { object: THREE.Object3D }>(hits: readonly T[], isThing: (object: THREE.Object3D) => boolean): readonly T[] {
  const solid = hits.findIndex(hit => !isFaintProp(hit.object));
  return solid > 0 && isThing(hits[solid].object) ? hits.slice(solid) : hits;
}

/** What a click in play means: cobwebs, mist and light shafts in front give way to a thing behind them (an item, a body,
 *  a chest), but not to the bare wall or floor. */
export function pastSeeThrough<T extends { object: THREE.Object3D }>(hits: readonly T[], isThing: (object: THREE.Object3D) => boolean): readonly T[] {
  const first = hits.findIndex(hit => isThing(hit.object) || !seeThrough(hit.object));
  return first > 0 && isThing(hits[first].object) ? hits.slice(first) : hits;
}
