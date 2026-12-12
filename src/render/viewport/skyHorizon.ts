import * as THREE from "three";
import { skyColorGLSL, skyFlash, skySun, skyTint } from "./sky";
import { horizonBandGLSL } from "./horizonBand";

let activeSky: THREE.ShaderMaterial | undefined;

// Three clones built-in uniform wrappers for each material. Plain array-like objects
// survive that clone by reference, so every draw reads the same sky without a scene walk.
// The one-element sampler array lets the renderer pick up a newly loaded sky texture.
export const horizonFogUniforms = {
  bandMap: { value: { length: 1, get 0() { return activeSky?.uniforms.bandMap.value[0]; } } },
  bandProjection: { value: {
    get x() { return activeSky?.uniforms.bandProjection.value.x ?? 0; },
    get y() { return activeSky?.uniforms.bandProjection.value.y ?? 0; },
    get z() { return activeSky?.uniforms.bandProjection.value.z ?? 0; },
    get w() { return activeSky?.uniforms.bandProjection.value.w ?? 0; },
  } },
  bandAtmosphere: { value: {
    get x() { return activeSky?.uniforms.bandAtmosphere.value.x ?? 0; },
    get y() { return activeSky?.uniforms.bandAtmosphere.value.y ?? 0; },
    get z() { return activeSky?.uniforms.bandAtmosphere.value.z ?? 0; },
    get w() { return activeSky?.uniforms.bandAtmosphere.value.w ?? 0; },
  } },
  horizonMap: { value: { length: 1, get 0() { return activeSky?.uniforms.map.value; } } },
  horizonMode: { value: {
    get x() { return activeSky ? 1 : 0; },
    get y() { return activeSky?.uniforms.gradientMode.value ?? 0; },
    get z() { return skyFlash.value; },
  } },
  horizonSunDir: { value: {
    get x() { return skySun.direction.value.x; },
    get y() { return skySun.direction.value.y; },
    get z() { return skySun.direction.value.z; },
  } },
  horizonSunColor: { value: {
    get r() { return skySun.color.value.r; },
    get g() { return skySun.color.value.g; },
    get b() { return skySun.color.value.b; },
  } },
  horizonTint: { value: {
    get r() { return skyTint.value.r; },
    get g() { return skyTint.value.g; },
    get b() { return skyTint.value.b; },
  } },
};

export const horizonFogGLSL = `
  varying vec3 vHorizonView;
  uniform sampler2D horizonMap[1];
  uniform vec3 horizonMode, horizonSunDir, horizonSunColor, horizonTint;
  ${skyColorGLSL}
  ${horizonBandGLSL}
`;

export function createSkyHorizon(scene: THREE.Scene, getSky: () => THREE.ShaderMaterial) {
  let background: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | undefined;
  let sky: THREE.ShaderMaterial | undefined;

  function set(enabled: boolean) {
    if (enabled && !background) {
      sky = getSky();
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      const material = new THREE.ShaderMaterial({
        uniforms: sky.uniforms,
        defines: sky.defines,
        depthWrite: false,
        vertexShader: `
          varying vec3 vWorld;
          void main() {
            vec4 view = inverse(projectionMatrix) * vec4(position.xy, 0.0, 1.0);
            vWorld = cameraPosition + transpose(mat3(viewMatrix)) * view.xyz;
            gl_Position = vec4(position.xy, 1.0, 1.0);
          }
        `,
        fragmentShader: sky.fragmentShader,
      });
      background = new THREE.Mesh(geometry, material);
      background.frustumCulled = false;
      background.renderOrder = -Infinity;
      scene.add(background);
    }
    activeSky = enabled ? sky : undefined;
    if (background) background.visible = enabled;
  }

  return {
    set,
    dispose() {
      if (activeSky === sky) activeSky = undefined;
      if (!background) return;
      background.removeFromParent();
      background.geometry.dispose();
      background.material.dispose();
    },
  };
}
