import type { MeshStandardMaterial } from "three";
import type { TextureTuning } from "../render/textureTuning";

export function applyAssetWallTuning(material: MeshStandardMaterial, tuning?: TextureTuning) {
  material.normalScale.setScalar(tuning?.normal ?? 1);
  material.roughness = material.roughnessMap ? 1 : Math.min(1, 0.55 * (tuning?.rough ?? 1));
  material.metalness = material.metalnessMap ? 1 : Math.min(1, 0.45 * (tuning?.metal ?? 1));
}
