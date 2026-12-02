import { Mesh, MeshStandardMaterial, type Object3D } from "three";
import { surfaceAlphaMaterial, type SurfaceAlpha } from "../../game/surfaceAlpha";
import { useLightGrid, type LightGridUniforms } from "../lightGrid";
import { copyPropBillboardShader } from "./propBillboard";

export function createPropAlphaMaterial(root: Object3D, lightGrid: LightGridUniforms) {
  let material: MeshStandardMaterial | undefined;
  root.traverse(object => {
    if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return;
    if (!material) {
      material = object.material.clone();
      copyPropBillboardShader(object.material, material);
      useLightGrid(material, lightGrid);
      material.setValues(surfaceAlphaMaterial({ alphaBlend: true }));
      material.forceSinglePass = true;
    }
    object.material = material;
    object.castShadow = false;
    // (no depth write, yet the editor and interactions must still point at it)
    object.userData.pickTransparentProp = true;
  });
  return material;
}

export function updatePropAlphaMaterial(material: MeshStandardMaterial, alpha: SurfaceAlpha) {
  material.opacity = surfaceAlphaMaterial(alpha).opacity;
}
