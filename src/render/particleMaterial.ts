// A drifting particle that shows in the light around it: its colour split between its own glow and what the baked
// light grid and the lamps near it make of it.
import * as THREE from "three";
import { useLightGrid, type LightGridUniforms } from "./lightGrid";

export function litParticleMaterial(light: LightGridUniforms, parameters: THREE.MeshStandardMaterialParameters) {
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, emissiveMap: parameters.map ?? null, ...parameters });
  useLightGrid(material, light);
  const lit = material.onBeforeCompile, key = material.customProgramCacheKey();
  // (a speck has no face to speak of: lit as if it looked up, from wherever it is seen)
  material.customProgramCacheKey = () => `${key}|particle`;
  material.onBeforeCompile = (shader, renderer) => {
    lit.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\nnormal = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0));");
  };
  return material;
}

export function tintParticle(material: THREE.MeshStandardMaterial, color: THREE.Color, own: number) {
  material.color.copy(color).multiplyScalar(1 - own);
  material.emissive.copy(color).multiplyScalar(own);
}
