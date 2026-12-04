// The sun's shafts through window and roof openings (see sunBeamSpecs.ts): faint additive slices of the opening's
// picture along the light's way, and dust that drifts about inside and glints. All of it moves on the GPU.
import * as THREE from "three";
import { SKY_MASK } from "./skyHoles";
import type { SunBeam } from "./sunBeamSpecs";

const SLICE_STEP = 0.035;
const MAX_SLICES = 96;
// motes per square world unit of open window and per unit of beam
const DUST = 260;
const MAX_DUST = 600;
// as far as the map's dust density factor goes
const DENSITY_LIMIT = 3;

export interface SunBeamLook {
  sunBeams: boolean;
  sunBeamStrength: number;
  sunDustDensity: number;
  sunDustSize: number;
  sunDustOpacity: number;
}

// what both shaders share: a spot of the beam traced back to the opening, and the mask there
const COMMON = `
uniform sampler2D uMask;
uniform vec3 uOrigin, uU, uV, uDir;
uniform vec4 uRect;
uniform float uLength, uTime;
float openAt(vec2 st) {
  if (st.x < 0.0 || st.x > 1.0 || st.y < 0.0 || st.y > 1.0) return 0.0;
  return 1.0 - texture2D(uMask, uRect.xy + st * uRect.zw).r;
}`;

// how far (world units) a slice reaches past the opening's rectangle, for the samples moved off it
const MARGIN = 0.3;

const SLICE_VERTEX = `
attribute float aAt;
varying vec3 vWorld;
uniform vec3 uOrigin, uU, uV, uDir;
uniform float uLength;
#include <fog_pars_vertex>
void main() {
  vec2 pad = ${MARGIN.toFixed(2)} / vec2(length(uU), length(uV));
  vec2 st = position.xy * (1.0 + 2.0 * pad) - pad;
  vWorld = uOrigin + uU * st.x + uV * st.y + uDir * (aAt * uLength);
  vec4 mvPosition = viewMatrix * vec4(vWorld, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const SLICE_FRAGMENT = `${COMMON}
uniform vec3 uColor;
uniform float uAlpha, uStrength;
uniform float uFloor, uSlices;
// from world offsets to (across, down, along) the beam, each 0..1
uniform mat3 uToBeam;
varying vec3 vWorld;
#include <fog_pars_fragment>
void main() {
  // The slices would show as stripes, worst seen edge on: each pixel takes its sample somewhere between this
  // slice and the next along its own line of sight, so together they cover the space evenly (a fine grain).
  vec3 ray = normalize(vWorld - cameraPosition);
  vec3 n = normalize(cross(uU, uV));
  float apart = uLength / uSlices * abs(dot(uDir, n));
  float step = apart / max(abs(dot(ray, n)), apart / ${MARGIN.toFixed(2)});
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  vec3 p = vWorld + ray * jitter * step;
  vec3 local = uToBeam * (p - uOrigin);
  vec2 st = local.xy;
  float at = local.z;
  if (at < 0.0 || at > 1.0) discard;
  // (softened: a little of the mask around the spot)
  vec2 d = vec2(0.02 + 0.08 * at) / max(vec2(length(uU), length(uV)), vec2(0.1)) * 0.5;
  float open = (openAt(st) * 2.0 + openAt(st + vec2(d.x, 0.0)) + openAt(st - vec2(d.x, 0.0))
    + openAt(st + vec2(0.0, d.y)) + openAt(st - vec2(0.0, d.y))) / 6.0;
  float swirl = 0.85 + 0.15 * sin(p.x * 7.0 + uTime * 0.3) * sin(p.y * 9.0 - uTime * 0.23) * sin(p.z * 8.0 + uTime * 0.17);
  float fade = (1.0 - at * at) * smoothstep(0.0, 0.06, at) * smoothstep(0.05, 0.35, distance(cameraPosition, p))
    * smoothstep(0.0, 0.12, p.y - uFloor);
  float alpha = uAlpha * uStrength * open * swirl * fade;
  #ifdef USE_FOG
    alpha *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor = vec4(uColor * alpha, 1.0);
  #include <colorspace_fragment>
}`;

const DUST_VERTEX = `${COMMON}
attribute vec3 aSpot;
attribute vec4 aSeed;
uniform float uSize;
varying vec2 vLocal;
varying float vShine;
#include <fog_pars_vertex>
void main() {
  // each mote circles slowly about its spot, creeping along the beam
  float t = fract(aSpot.z + uTime * (aSeed.x - 0.5) * 0.012);
  vec3 p = uOrigin + uU * aSpot.x + uV * aSpot.y + uDir * (t * uLength);
  p += vec3(
    sin(uTime * (0.11 + aSeed.y * 0.17) + aSeed.x * 40.0) + 0.5 * sin(uTime * 0.37 + aSeed.z * 30.0),
    sin(uTime * (0.09 + aSeed.z * 0.13) + aSeed.y * 50.0) + 0.5 * sin(uTime * 0.29 + aSeed.w * 20.0),
    sin(uTime * (0.10 + aSeed.w * 0.15) + aSeed.z * 60.0) + 0.5 * sin(uTime * 0.33 + aSeed.x * 10.0)
  ) * 0.045;
  // back along the light to the opening's plane: lit if that meets a hole
  vec3 n = cross(uU, uV);
  float s = dot(p - uOrigin, n) / dot(uDir, n);
  vec3 q = p - uDir * s - uOrigin;
  float lit = openAt(vec2(dot(q, uU) / dot(uU, uU), dot(q, uV) / dot(uV, uV)))
    * step(0.0, s) * (1.0 - smoothstep(0.7 * uLength, uLength, s)) * smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.92, 1.0, t));
  // a flake turning in the light: dim mostly, now and then a flash
  float glint = pow(0.5 + 0.5 * sin(uTime * (0.5 + aSeed.y * 1.6) + aSeed.w * 80.0), 24.0);
  vShine = lit * (0.22 + 0.2 * aSeed.z + 1.6 * glint);
  vLocal = position.xy * 2.0;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  vShine *= smoothstep(0.08, 0.3, -mvPosition.z);
  mvPosition.xy += position.xy * (0.004 + 0.006 * aSeed.x) * uSize * (1.0 + 0.5 * glint);
  gl_Position = lit > 0.0 ? projectionMatrix * mvPosition : vec4(2.0, 2.0, 2.0, 1.0);
  #include <fog_vertex>
}`;

const DUST_FRAGMENT = `
uniform vec3 uColor;
uniform float uDust, uOpacity;
varying vec2 vLocal;
varying float vShine;
#include <fog_pars_fragment>
void main() {
  float alpha = max(0.0, 1.0 - dot(vLocal, vLocal)) * vShine * uDust * uOpacity;
  #ifdef USE_FOG
    alpha *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.35) * alpha, 1.0);
  #include <colorspace_fragment>
}`;

export function createSunBeams(scene: THREE.Scene, quality: number) {
  const group = new THREE.Group();
  group.name = "sun-beams";
  scene.add(group);
  const time = { value: 0 };
  // the map's factors, shared by every beam: changed without making them anew
  const strengthFactor = { value: 1 }, size = { value: 1 }, opacity = { value: 1 };
  let density = 1, enabled = true, layerShown = true;
  let dusts: { geometry: THREE.InstancedBufferGeometry; count: number }[] = [];
  const apply = () => {
    group.visible = enabled && layerShown;
    for (const d of dusts) d.geometry.instanceCount = Math.round(d.count * density);
  };
  let owned: { dispose(): void }[] = [];
  let shownKey = "";
  const clear = () => {
    group.clear();
    for (const thing of owned) thing.dispose();
    owned = [];
    dusts = [];
  };

  // `strength`: the map's sun strength (about 0..3)
  function set(key: string, make: () => SunBeam[], color: number, strength: number) {
    if (key === shownKey) return;
    shownKey = key;
    clear();
    const beams = make();
    const textures = new Map<Uint8Array, THREE.DataTexture>();
    const bright = Math.min(2, Math.sqrt(Math.max(0, strength)));
    beams.forEach((beam, index) => {
      let mask = textures.get(beam.mask);
      if (!mask) {
        mask = new THREE.DataTexture(beam.mask.map((solid) => solid * 255), SKY_MASK, SKY_MASK, THREE.RedFormat);
        mask.minFilter = mask.magFilter = THREE.LinearFilter;
        mask.needsUpdate = true;
        textures.set(beam.mask, mask);
        owned.push(mask);
      }
      const slices = Math.max(6, Math.round(Math.min(MAX_SLICES, beam.length / SLICE_STEP) * Math.max(0.5, quality)));
      const uniforms = {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        uMask: { value: mask },
        uOrigin: { value: new THREE.Vector3(...beam.origin) },
        uU: { value: new THREE.Vector3(...beam.u) },
        uV: { value: new THREE.Vector3(...beam.v) },
        uDir: { value: new THREE.Vector3(...beam.direction) },
        uRect: { value: new THREE.Vector4(...beam.rect) },
        uLength: { value: beam.length },
        uTime: time,
        uStrength: strengthFactor,
        uSize: size,
        uOpacity: opacity,
        uFloor: { value: beam.floor },
        uSlices: { value: slices },
        uToBeam: { value: new THREE.Matrix3().set(
          beam.u[0], beam.v[0], beam.direction[0] * beam.length,
          beam.u[1], beam.v[1], beam.direction[1] * beam.length,
          beam.u[2], beam.v[2], beam.direction[2] * beam.length,
        ).invert() },
        uColor: { value: new THREE.Color(color) },
        // (the same glow however many slices make it up)
        uAlpha: { value: 0.16 * bright * beam.clear * Math.min(1.5, beam.length) / slices },
        uDust: { value: 0.55 * bright * beam.clear },
      };
      const material = (vertexShader: string, fragmentShader: string) => {
        const made = new THREE.ShaderMaterial({
          uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: true,
          blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        });
        owned.push(made);
        return made;
      };
      const quad = (offset: number, attributes: Record<string, THREE.InstancedBufferAttribute>, count: number) => {
        const plane = new THREE.PlaneGeometry(1, 1);
        plane.translate(offset, offset, 0);
        const geometry = new THREE.InstancedBufferGeometry();
        geometry.index = plane.index;
        geometry.setAttribute("position", plane.getAttribute("position"));
        for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute);
        geometry.instanceCount = count;
        owned.push(geometry);
        return geometry;
      };
      const shaft = new THREE.Mesh(
        quad(0.5, { aAt: new THREE.InstancedBufferAttribute(Float32Array.from({ length: slices }, (_, i) => (i + 0.5) / slices), 1) }, slices),
        material(SLICE_VERTEX, SLICE_FRAGMENT),
      );

      const across = Math.hypot(...beam.u), down = Math.hypot(...beam.v);
      const openArea = beam.holes.length / (SKY_MASK * SKY_MASK * beam.rect[2] * beam.rect[3]) * across * down;
      const count = Math.max(1, Math.round(Math.min(MAX_DUST, openArea * beam.length * DUST) * quality));
      let seed = 7919 * (index + 1);
      const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
      const most = count * DENSITY_LIMIT;
      const spots = new Float32Array(most * 3), seeds = new Float32Array(most * 4);
      for (let i = 0; i < most; i++) {
        const [u, v] = beam.holes[Math.floor(random() * beam.holes.length)];
        spots.set([u + (random() - 0.5) / (SKY_MASK * beam.rect[2]), v + (random() - 0.5) / (SKY_MASK * beam.rect[3]), random()], i * 3);
        seeds.set([random(), random(), random(), random()], i * 4);
      }
      const dust = new THREE.Mesh(
        quad(0, { aSpot: new THREE.InstancedBufferAttribute(spots, 3), aSeed: new THREE.InstancedBufferAttribute(seeds, 4) }, most),
        material(DUST_VERTEX, DUST_FRAGMENT),
      );
      dusts.push({ geometry: dust.geometry as THREE.InstancedBufferGeometry, count });
      for (const mesh of [shaft, dust]) {
        mesh.frustumCulled = false;
        mesh.raycast = () => {};
        group.add(mesh);
      }
      shaft.onBeforeRender = () => { time.value = (performance.now() / 1000) % 10000; };
    });
    apply();
  }

  return {
    set,
    setVisible(visible: boolean) { layerShown = visible; apply(); },
    // (each frame)
    setLook(look: SunBeamLook) {
      strengthFactor.value = look.sunBeamStrength;
      size.value = look.sunDustSize;
      opacity.value = look.sunDustOpacity;
      if (enabled === look.sunBeams && density === look.sunDustDensity) return;
      enabled = look.sunBeams;
      density = Math.min(DENSITY_LIMIT, Math.max(0, look.sunDustDensity));
      apply();
    },
    dispose() { clear(); scene.remove(group); },
  };
}

export type SunBeams = ReturnType<typeof createSunBeams>;
