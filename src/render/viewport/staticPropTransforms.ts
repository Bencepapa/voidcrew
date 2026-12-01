import type { Object3D } from "three";
import type { PropType } from "../../game/props";

export function freezeStaticProp(root: Object3D, kind: PropType["kind"]) {
  if (kind !== "operable" && kind !== "puddle") updateStaticPropTransforms(root);
}

// The deck and its props' parents stay fixed between placement edits.
export function updateStaticPropTransforms(root: Object3D) {
  root.parent?.updateWorldMatrix(true, false);
  root.traverse(object => {
    object.updateMatrix();
    if (object.parent) object.matrixWorld.multiplyMatrices(object.parent.matrixWorld, object.matrix);
    else object.matrixWorld.copy(object.matrix);
    object.matrixAutoUpdate = false;
    object.matrixWorldAutoUpdate = false;
    object.matrixWorldNeedsUpdate = false;
  });
}
