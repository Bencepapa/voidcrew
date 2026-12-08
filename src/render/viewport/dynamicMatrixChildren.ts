import type { Object3D } from "three";

const childrenByParent = new WeakMap<Object3D, Set<Object3D>>();

// Index the viewport's two broad containers without changing their render or picking hierarchy.
export function trackMatrixChildren(parent: Object3D, isStatic: (child: Object3D) => boolean) {
  const dynamic = new Set(parent.children.filter(child => !isStatic(child)));
  childrenByParent.set(parent, dynamic);
  parent.addEventListener("childadded", ({ child }) => {
    if (!isStatic(child)) dynamic.add(child);
  });
  parent.addEventListener("childremoved", ({ child }) => { dynamic.delete(child); });
}

export function setMatrixChildStatic(child: Object3D, frozen: boolean) {
  const dynamic = child.parent && childrenByParent.get(child.parent);
  if (frozen) dynamic?.delete(child);
  else dynamic?.add(child);
}

export function updateDynamicMatrixWorld(root: Object3D) {
  const dynamic = childrenByParent.get(root);
  if (!dynamic) {
    root.updateMatrixWorld(true);
    return;
  }
  root.updateWorldMatrix(false, false, true);
  for (const child of dynamic) updateDynamicMatrixWorld(child);
}
