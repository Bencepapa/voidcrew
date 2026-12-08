import type { Object3D } from "three";
import { setMatrixChildStatic, trackMatrixChildren, updateDynamicMatrixWorld } from "./dynamicMatrixChildren";

declare global {
  interface Window {
    __voidcrewStaticMatrices?: boolean;
  }
}

if (typeof window !== "undefined") window.__voidcrewStaticMatrices ??= true;

const staticRoots = new WeakMap<Object3D, Object3D | undefined>();
const movingRoots = new WeakSet<Object3D>();
const enabled = () => typeof window === "undefined" || window.__voidcrewStaticMatrices !== false;

// Keep matrices available to picking, instancing and capture code before the renderer runs.
export function updatePlacedMatrices(root: Object3D) {
  updateMatrices(root);
}

function updateMatrices(root: Object3D, automatic?: boolean) {
  const placementParent = root.parent ?? staticRoots.get(root);
  placementParent?.updateWorldMatrix(true, false);
  root.traverse(object => {
    if (automatic !== undefined) {
      object.matrixAutoUpdate = automatic;
      object.matrixWorldAutoUpdate = automatic;
    }
    object.updateMatrix();
    const parent = object === root ? placementParent : object.parent;
    if (parent) object.matrixWorld.multiplyMatrices(parent.matrixWorld, object.matrix);
    else object.matrixWorld.copy(object.matrix);
    object.matrixWorldNeedsUpdate = false;
  });
}

export function registerStaticMatrices(root: Object3D, placementParent?: Object3D) {
  staticRoots.set(root, placementParent);
  let automatic = !enabled();
  for (let ancestor: Object3D | null = root; !automatic && ancestor; ancestor = ancestor.parent) {
    automatic = movingRoots.has(ancestor);
  }
  updateMatrices(root, automatic);
  setMatrixChildStatic(root, isStaticProp(root));
}

export function setStaticPropMoving(root: Object3D, moving: boolean) {
  if (!staticRoots.has(root)) return;
  if (moving) movingRoots.add(root);
  else movingRoots.delete(root);
  updateMatrices(root, moving || !enabled());
  setMatrixChildStatic(root, !moving);
}

export function refreshStaticPropPlacement(root: Object3D) {
  if (staticRoots.has(root)) updatePlacedMatrices(root);
}

export function isStaticProp(root: Object3D) {
  return staticRoots.has(root) && !movingRoots.has(root);
}

export function trackViewportMatrixChildren(scene: Object3D, group: Object3D) {
  trackMatrixChildren(scene, isStaticProp);
  trackMatrixChildren(group, isStaticProp);
}

export function updateViewportMatrixWorld(scene: Object3D) {
  if (enabled()) updateDynamicMatrixWorld(scene);
  else scene.updateMatrixWorld();
}

export function createStaticMatrixSync(scene: Object3D, props: ReadonlyMap<number, Object3D>) {
  let previous = enabled();
  return () => {
    const next = enabled();
    if (next === previous) return;
    previous = next;
    function sync(root: Object3D) {
      if (staticRoots.has(root)) {
        updateMatrices(root, !next || movingRoots.has(root));
        return;
      }
      for (const child of root.children) sync(child);
    }
    sync(scene);
    for (const prop of props.values()) if (!prop.parent) sync(prop);
  };
}
