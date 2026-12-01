import type { Object3D, Scene } from "three";
import { createPropInstances } from "./propInstances";

export function createGrassInstances(scene: Scene, props: ReadonlyMap<number, Object3D>, excluded?: ReadonlySet<number>) {
  return createPropInstances(scene, props, {
    include: (root, index) => !root.matrixAutoUpdate && !excluded?.has(index),
  });
}
