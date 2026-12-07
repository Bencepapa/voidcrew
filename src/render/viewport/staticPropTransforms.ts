import type { Object3D } from "three";
import type { PropType } from "../../game/props";
import { registerStaticMatrices } from "./staticSceneMatrices";

export { updatePlacedMatrices as updateStaticPropTransforms } from "./staticSceneMatrices";

export function freezeStaticProp(root: Object3D, kind: PropType["kind"], placementParent?: Object3D) {
  if (kind !== "operable" && kind !== "puddle") registerStaticMatrices(root, placementParent);
}
