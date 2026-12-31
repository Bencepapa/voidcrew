// Heat haze (see game/haze.ts). Where the air shimmers is marked in the scene picture's alpha channel by soft upright
// sheets, so walls and props in front hide it by the ordinary depth test; a post pass then bends the picture there.
// The sheets are shown only while the post pipeline draws the screen (see postPipeline.ts): reflection captures and
// plain renders never see them.
import * as THREE from "three";
import type { HazeSpec } from "../game/haze";

export interface PlacedHaze extends HazeSpec {
  x: number;
  y: number;
  z: number;
}

const MARK_VERTEX = `
uniform vec3 uBase;
uniform float uWidth, uHeight;
varying vec2 vAt;
varying float vNear;
void main() {
  vAt = vec2(position.x * 2.0, position.y);
  vec3 toEye = cameraPosition - uBase;
  vec3 right = normalize(vec3(toEye.z, 0.0, -toEye.x) + vec3(1e-5, 0.0, 0.0));
  vec3 p = uBase + right * (position.x * uWidth) + vec3(0.0, position.y * uHeight, 0.0);
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  vNear = smoothstep(0.1, 0.5, -mvPosition.z);
  gl_Position = projectionMatrix * mvPosition;
}`;

// alpha: 1 leaves the picture be, less bends it
const MARK_FRAGMENT = `
uniform float uTime, uStrength, uSpeed;
varying vec2 vAt;
varying float vNear;
void main() {
  float x = abs(vAt.x) / (0.7 + 0.3 * vAt.y);
  float soft = (1.0 - smoothstep(0.35, 1.0, x)) * smoothstep(0.0, 0.12, vAt.y) * (1.0 - smoothstep(0.45, 1.0, vAt.y));
  float rise = vAt.y * 13.0 - uTime * uSpeed * 5.0;
  float pockets = 0.7 + 0.3 * sin(rise + vAt.x * 3.0) * sin(rise * 0.57 - vAt.x * 5.0);
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0 - clamp(soft * pockets * vNear * uStrength / 3.0, 0.0, 1.0));
}`;

// The layered waves of the pass, on the marked pixels.
export const HeatHazeShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, uTime: { value: 0 }, uFine: { value: 1 } },
  vertexShader: `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
  fragmentShader: `
uniform sampler2D tDiffuse;
// (more: smaller and quicker waves; the owner of the sheets may ask for them, see userData.fine)
uniform float uTime, uFine;
varying vec2 vUv;
void main() {
  vec4 here = texture2D(tDiffuse, vUv);
  float mask = clamp(1.0 - here.a, 0.0, 1.0);
  vec3 color = here.rgb;
  if (mask > 0.001) {
    vec2 uv = vUv * uFine;
    float t = uTime * uFine;
    float dx = sin(uv.y * 40.0 + t * 3.7) * 0.3 + sin(uv.y * 23.0 - t * 2.3 + uv.x * 10.0) * 0.4 + sin(uv.y * 67.0 + t * 5.1) * 0.3;
    float dy = sin(uv.x * 35.0 + t * 2.9) * 0.3 + cos(uv.y * 50.0 + t * 4.3 + uv.x * 8.0) * 0.4 + sin(uv.x * 60.0 - t * 3.5) * 0.3
      + sin(uv.x * 15.0 + t * 1.5) * 0.5;
    vec2 offset = vec2(dx, dy * 1.5) * 0.016 * mask / sqrt(uFine);
    // (not taking in what is outside the haze, something in front of it say: only as far as the mark goes there too)
    float there = clamp(1.0 - texture2D(tDiffuse, vUv + offset).a, 0.0, 1.0);
    color = texture2D(tDiffuse, vUv + offset * min(1.0, there / mask)).rgb;
  }
  gl_FragColor = vec4(color, 1.0);
}`,
};

export function createHeatHaze(scene: THREE.Scene) {
  const group = new THREE.Group();
  group.name = "heat-haze";
  group.visible = false;
  scene.add(group);
  scene.userData.heatHaze = group;
  const time = { value: 0 };
  const plane = new THREE.PlaneGeometry(1, 1);
  plane.translate(0, 0.5, 0);
  let materials: THREE.Material[] = [];
  const clear = () => {
    group.clear();
    for (const m of materials) m.dispose();
    materials = [];
    group.userData.count = 0;
  };
  let shown = true;
  return {
    set(list: PlacedHaze[]) {
      clear();
      for (const haze of list) {
        const material = new THREE.ShaderMaterial({
          vertexShader: MARK_VERTEX, fragmentShader: MARK_FRAGMENT,
          uniforms: {
            uBase: { value: new THREE.Vector3(haze.x, haze.y, haze.z) }, uTime: time,
            uWidth: { value: haze.width }, uHeight: { value: haze.height },
            uStrength: { value: haze.strength }, uSpeed: { value: haze.speed },
          },
          side: THREE.DoubleSide, transparent: true, depthWrite: false,
          // (the colour stays; the alpha keeps the strongest mark)
          blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor,
          blendEquationAlpha: THREE.MinEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
        });
        materials.push(material);
        const sheet = new THREE.Mesh(plane, material);
        sheet.frustumCulled = false;
        sheet.raycast = () => {};
        // (after everything else that is see-through)
        sheet.renderOrder = 1000;
        sheet.onBeforeRender = () => { time.value = (performance.now() / 1000) % 10000; };
        group.add(sheet);
      }
      group.userData.count = shown ? list.length : 0;
      group.userData.total = list.length;
    },
    setVisible(visible: boolean) { shown = visible; group.userData.count = visible ? group.userData.total ?? 0 : 0; },
    dispose() { clear(); plane.dispose(); scene.remove(group); delete scene.userData.heatHaze; },
  };
}
