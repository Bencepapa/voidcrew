import type { Object3D, Scene } from "three";
import { createPropInstances } from "./propInstances";

export function createCrateInstances(
  scene: Scene, props: ReadonlyMap<number, Object3D>, reuseMatrices = true, excluded?: ReadonlySet<number>,
) {
  return createPropInstances(scene, props, {
    include: (root, index) => root.userData.propType === "crate1" && !excluded?.has(index),
    uploadEveryFrame: !reuseMatrices,
  });
}
