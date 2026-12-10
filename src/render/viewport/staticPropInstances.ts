import type { Object3D, Scene } from "three";
import { createPropInstances } from "./propInstances";
import { isStaticProp } from "./staticSceneMatrices";

export function createStaticPropInstances(scene: Scene, props: ReadonlyMap<number, Object3D>, excluded?: ReadonlySet<number>) {
  return createPropInstances(scene, props, {
    include: (root, index) => isStaticProp(root) && !excluded?.has(index),
  });
}
