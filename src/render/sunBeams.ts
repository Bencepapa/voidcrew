// The sun's shafts through window and roof openings (see sunBeamSpecs.ts): faint additive slices of the opening's
// picture along the light's way, and dust that drifts about inside and glints. All of it moves on the GPU.
import * as THREE from "three";
import { createHalfShafts } from "./halfShafts";
import { SKY_MASK } from "./skyHoles";
import type { SmokeBody } from "./smoke";
import { raymarchSteps, type SunBeamMode } from "./sunBeamMode";
import type { SunBeam } from "./sunBeamSpecs";

const SLICE_STEP = 0.05;
const MAX_SLICES = 64;
// (a placed shaft's slices are cut to its own box, so fewer do)
const MAX_VOLUME_SLICES = 40;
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
  sunBeamSwirl: number;
}

// what the placed shafts get: as each is set up
export const PLAIN_LOOK: SunBeamLook = { sunBeams: true, sunBeamStrength: 1, sunDustDensity: 1, sunDustSize: 1, sunDustOpacity: 1, sunBeamSwirl: 1 };

// a small tiling noise for the haze: random values, smoothed by the texture's own filtering
function hazeNoise(size = 24) {
  let seed = 12345;
  const data = Uint8Array.from({ length: size ** 3 }, () => (seed = (seed * 1664525 + 1013904223) >>> 0) >>> 24);
  const texture = new THREE.Data3DTexture(data, size, size, size);
  texture.format = THREE.RedFormat;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

// what both shaders share: a spot of the beam traced back to the opening, and the mask there
const COMMON = `
uniform sampler2D uMask;
uniform vec3 uOrigin, uU, uV, uDir;
uniform vec4 uRect;
uniform float uLength, uTime;
// how much wider the shaft gets by its end; 0: its shape is the mask's holes, 1: round, 2: a rectangle
uniform float uFlare, uShape;
// where a spot of the opening's plane is at, 'at' along: the shaft widens about its middle
vec2 narrowed(vec2 st, float at) {
  return (st - 0.5) / (1.0 + uFlare * at) + 0.5;
}
float openAt(vec2 st) {
  if (uShape > 0.5) {
    vec2 c = abs(st - 0.5) * 2.0;
    return 1.0 - smoothstep(0.55, 1.0, uShape < 1.5 ? length(c) : max(c.x, c.y));
  }
  if (st.x < 0.0 || st.x > 1.0 || st.y < 0.0 || st.y > 1.0) return 0.0;
  return 1.0 - texture2D(uMask, uRect.xy + st * uRect.zw).r;
}`;

// how far (world units) a slice reaches past the opening's rectangle, for the samples moved off it
const MARGIN = 0.3;

const SLICE_VERTEX = `
attribute float aAt;
varying vec3 vWorld;
uniform vec3 uOrigin, uU, uV, uDir;
uniform float uLength, uFlare;
// (VOLUME) the corners of a placed shaft's box, and how far apart (world units) its slices come out
uniform vec3 uCorners[8];
uniform float uSlices;
varying float vStep;
#include <fog_pars_vertex>
void main() {
#ifdef VOLUME
  // A placed shaft points anywhere and is seen from anywhere: its slices face the viewer, so it is as full from
  // the side as along it.
  // (each slice no larger than the box looks from here, and only through its depth ahead of the viewer)
  vec3 lo = vec3(1e9), hi = vec3(-1e9);
  for (int i = 0; i < 8; i++) {
    vec3 corner = (viewMatrix * vec4(uCorners[i], 1.0)).xyz;
    lo = min(lo, corner);
    hi = max(hi, corner);
  }
  float ahead = max(lo.z, min(hi.z, -0.05));
  vStep = (ahead - lo.z) / uSlices;
  vec4 mvPosition = vec4(mix(lo.xy, hi.xy, position.xy), mix(lo.z, ahead, aAt), 1.0);
  vWorld = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;
#else
  vec2 pad = ${MARGIN.toFixed(2)} / vec2(length(uU), length(uV));
  vec2 st = position.xy * (1.0 + 2.0 * pad) - pad;
  st = (st - 0.5) * (1.0 + uFlare * aAt) + 0.5;
  vWorld = uOrigin + uU * st.x + uV * st.y + uDir * (aAt * uLength);
  vec4 mvPosition = viewMatrix * vec4(vWorld, 1.0);
#endif
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const SLICE_FRAGMENT = `${COMMON}
// (drawn small, see halfShafts.ts: the scene's depth to hide behind)
uniform highp sampler2D uSceneDepth;
uniform vec2 uHalfSize;
uniform vec3 uColor;
uniform float uAlpha, uStrength;
uniform float uFloor, uSlices;
varying float vStep;
// from world offsets to (across, down, along) the beam, each 0..1
uniform mat3 uToBeam;
varying vec3 vWorld;
// the haze drifting in the shaft (a small tiling noise)
uniform highp sampler3D uNoise;
uniform float uSwirl, uSwirlLook;
#include <fog_pars_fragment>
void main() {
  if (gl_FragCoord.z > texture2D(uSceneDepth, gl_FragCoord.xy / uHalfSize).r) discard;
  // The slices would show as stripes, worst seen edge on: each pixel takes its sample somewhere between this
  // slice and the next along its own line of sight, so together they cover the space evenly (a fine grain).
  vec3 ray = normalize(vWorld - cameraPosition);
  #ifdef VOLUME
    float step = vStep / max(0.3, abs(dot(ray, vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]))));
  #else
    vec3 n = normalize(cross(uU, uV));
    float apart = uLength / uSlices * abs(dot(uDir, n));
    float step = apart / max(abs(dot(ray, n)), apart / ${MARGIN.toFixed(2)});
  #endif
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  vec3 p = vWorld + ray * jitter * step;
  vec3 local = uToBeam * (p - uOrigin);
  float at = local.z;
  if (at < 0.0 || at > 1.0) discard;
  vec2 st = narrowed(local.xy, at);
  #ifdef VOLUME
    // (its shape is soft in itself)
    float open = openAt(st);
  #else
    // (softened: a little of the mask around the spot)
    vec2 d = vec2(0.02 + 0.08 * at) / max(vec2(length(uU), length(uV)), vec2(0.1)) * 0.5;
    float open = (openAt(st + d) + openAt(st - d) + openAt(st + vec2(d.x, -d.y)) + openAt(st + vec2(-d.x, d.y))) / 4.0;
  #endif
  // (most of a slice is beside the shaft: done with before the dearer rest and the blending)
  if (open < 0.004) discard;
  float swirl = 0.85 + 0.15 * sin(p.x * 7.0 + uTime * 0.3) * sin(p.y * 9.0 - uTime * 0.23) * sin(p.z * 8.0 + uTime * 0.17);
  #ifdef SWIRL
    // two drifts through the noise, one bending the other: slow curls
    float bend = texture(uNoise, p * 0.55 + vec3(uTime * 0.011, -uTime * 0.017, uTime * 0.008)).r;
    float curl = texture(uNoise, p * 1.15 + vec3(bend * 0.45) - vec3(uTime * 0.019, uTime * 0.006, -uTime * 0.013)).r;
    swirl = mix(swirl, 2.1 * smoothstep(0.25, 0.8, curl), min(1.0, uSwirl * uSwirlLook));
  #endif
  float fade = (1.0 - at * at) * smoothstep(0.0, 0.06, at) * smoothstep(0.05, 0.35, distance(cameraPosition, p))
    * smoothstep(0.0, 0.12, p.y - uFloor);
  float alpha = uAlpha * uStrength * open * swirl * fade / (1.0 + uFlare * at);
  #ifdef VOLUME
    alpha *= vStep;
  #endif
  #ifdef USE_FOG
    alpha *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor = vec4(uColor * alpha, 1.0);
  // (the slices add up as encoded colours, wherever they end up: see halfShafts.ts)
  gl_FragColor = sRGBTransferOETF(gl_FragColor);
}`;

// RAY MARCH: the whole shaft is one box (the beam's own space, widest end's width, the opening's plane to its end); each
// pixel of the box's far faces marches its line of sight through it in STEPS steps, adding up the same haze the slices
// would have crossed: the sum of the density over the stretch of the beam (its 'at', or for a placed shaft the depth
// ahead of the viewer) the ray passes, so the glow is the same however many steps. The start of the march is moved
// by a per-pixel noise (and each sample's spot a little sideways), so what is left of the steps is a fine grain.
const MARCH_VERTEX = `
varying vec3 vWorld;
// (VOLUME: as for the slices, how far apart ahead of the viewer they would come out)
varying float vStep;
uniform vec3 uCorners[8];
uniform float uSlices;
void main() {
  vWorld = position;
  vStep = 1.0;
#ifdef VOLUME
  float nearest = 1e9, farthest = -1e9;
  for (int i = 0; i < 8; i++) {
    float z = (viewMatrix * vec4(uCorners[i], 1.0)).z;
    nearest = min(nearest, z);
    farthest = max(farthest, z);
  }
  vStep = (max(nearest, min(farthest, -0.05)) - nearest) / uSlices;
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const MARCH_FRAGMENT = `${COMMON}
uniform highp sampler2D uSceneDepth;
uniform vec2 uHalfSize;
uniform vec3 uColor;
uniform float uAlpha, uStrength, uFloor, uBox, uSlices;
varying float vStep;
// (the vertex stage's own, read here for the depth's near and far)
uniform mat4 projectionMatrix;
uniform mat3 uToBeam;
varying vec3 vWorld;
uniform highp sampler3D uNoise;
uniform float uSwirl, uSwirlLook;
#include <fog_pars_fragment>
void main() {
  vec3 ray = normalize(vWorld - cameraPosition);
  vec3 forward = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float along = max(dot(ray, forward), 1e-3);
  // the box in the beam's own space: across and down 0.5 +- uBox, along 0..1
  vec3 o = uToBeam * (cameraPosition - uOrigin);
  vec3 d = uToBeam * ray;
  d = vec3(abs(d.x) < 1e-6 ? 1e-6 : d.x, abs(d.y) < 1e-6 ? 1e-6 : d.y, abs(d.z) < 1e-6 ? 1e-6 : d.z);
  vec3 lo = vec3(0.5 - uBox, 0.5 - uBox, 0.0), hi = vec3(0.5 + uBox, 0.5 + uBox, 1.0);
  vec3 ta = (lo - o) / d, tb = (hi - o) / d;
  vec3 tmin = min(ta, tb), tmax = max(ta, tb);
  float t0 = max(0.0, max(tmin.x, max(tmin.y, tmin.z)));
  float t1 = min(tmax.x, min(tmax.y, tmax.z));
  // (hidden behind what the scene has drawn: the march ends there)
  float z = texture2D(uSceneDepth, gl_FragCoord.xy / uHalfSize).r;
  float near = projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0), far = projectionMatrix[3][2] / (projectionMatrix[2][2] + 1.0);
  t1 = min(t1, near * far / (far - z * (far - near)) / along);
  if (t1 <= t0) discard;
  float dt = (t1 - t0) / float(STEPS);
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  // Each slice is encoded on its own before it is added (see halfShafts.ts), which lifts the faintest most: so the
  // slices a step stands for are each encoded, and added up by their number.
  vec3 sum = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    float t = t0 + (float(i) + noise) * dt;
    vec3 local = o + d * t;
    float at = clamp(local.z, 0.0, 1.0);
    vec3 p = cameraPosition + ray * t;
    vec2 st = narrowed(local.xy, at);
    #ifdef VOLUME
      float open = openAt(st);
    #else
      // (softened as the slices' is, by one sample somewhere about the spot instead of four)
      float angle = 6.2831853 * fract(noise + float(i) * 0.61803399);
      vec2 blur = vec2(cos(angle), sin(angle)) * (0.02 + 0.08 * at) / max(vec2(length(uU), length(uV)), vec2(0.1));
      float open = openAt(st + blur);
    #endif
    if (open < 0.004) continue;
    float swirl = 0.85 + 0.15 * sin(p.x * 7.0 + uTime * 0.3) * sin(p.y * 9.0 - uTime * 0.23) * sin(p.z * 8.0 + uTime * 0.17);
    #ifdef SWIRL
      float bend = texture(uNoise, p * 0.55 + vec3(uTime * 0.011, -uTime * 0.017, uTime * 0.008)).r;
      float curl = texture(uNoise, p * 1.15 + vec3(bend * 0.45) - vec3(uTime * 0.019, uTime * 0.006, -uTime * 0.013)).r;
      swirl = mix(swirl, 2.1 * smoothstep(0.25, 0.8, curl), min(1.0, uSwirl * uSwirlLook));
    #endif
    float fade = (1.0 - at * at) * smoothstep(0.0, 0.06, at) * smoothstep(0.05, 0.35, t)
      * smoothstep(0.0, 0.12, p.y - uFloor);
    float alpha = uAlpha * uStrength * open * swirl * fade / (1.0 + uFlare * at);
    #ifdef VOLUME
      alpha *= vStep;
    #endif
    #ifdef USE_FOG
      alpha *= 1.0 - smoothstep(fogNear, fogFar, t * along);
    #endif
    // (how many slices this step stands for: along the beam, or for a placed shaft ahead of the viewer)
    #ifdef VOLUME
      float count = dt * along / vStep;
    #else
      float count = dt * abs(d.z) * uSlices;
    #endif
    sum += count * sRGBTransferOETF(vec4(uColor * alpha, 1.0)).rgb;
  }
  gl_FragColor = vec4(sum, 1.0);
}`;

const DUST_VERTEX = `${COMMON}
attribute vec3 aSpot;
attribute vec4 aSeed;
uniform float uSize, uOwnSize;
uniform mat3 uToBeam;
// the steady stream the motes go with; and how stirred up they are by something passing (0..1), where, and how many
// are there when they are not
uniform vec3 uDrift, uStirAt;
uniform float uStir, uBase;
varying vec2 vLocal;
varying float vShine;
#include <fog_pars_vertex>
void main() {
  // each mote circles slowly about its spot, creeping along the beam
  vec3 shift = uToBeam * uDrift * uTime;
  float t = fract(aSpot.z + shift.z + uTime * (aSeed.x - 0.5) * 0.012);
  vec2 at = aSpot.xy;
  // (carried across, a mote comes back in on the far side: faint at the edges, so it is not seen to jump)
  float edge = 1.0;
  if (dot(uDrift, uDrift) > 0.0) {
    at = fract(at + shift.xy);
    vec2 e = smoothstep(vec2(0.0), vec2(0.12), at) * smoothstep(vec2(0.0), vec2(0.12), 1.0 - at);
    if (length(shift.xy) > 0.0) edge = e.x * e.y;
  }
  vec2 spot = (at - 0.5) * (1.0 + uFlare * t) + 0.5;
  vec3 p = uOrigin + uU * spot.x + uV * spot.y + uDir * (t * uLength);
  p += vec3(
    sin(uTime * (0.11 + aSeed.y * 0.17) + aSeed.x * 40.0) + 0.5 * sin(uTime * 0.37 + aSeed.z * 30.0),
    sin(uTime * (0.09 + aSeed.z * 0.13) + aSeed.y * 50.0) + 0.5 * sin(uTime * 0.29 + aSeed.w * 20.0),
    sin(uTime * (0.10 + aSeed.w * 0.15) + aSeed.z * 60.0) + 0.5 * sin(uTime * 0.33 + aSeed.x * 10.0)
  ) * 0.045;
  // stirred up near what passed: quick eddies, and as many motes again
  float stir = uStir * (1.0 - smoothstep(0.5, 1.3, distance(p, uStirAt)));
  p += stir * 0.09 * vec3(
    sin(uTime * (2.2 + aSeed.y * 2.0) + aSeed.z * 40.0),
    sin(uTime * (1.7 + aSeed.z * 2.0) + aSeed.w * 50.0),
    sin(uTime * (2.0 + aSeed.w * 2.0) + aSeed.x * 60.0));
  float extra = float(gl_InstanceID) < uBase ? 1.0 : stir;
  // back along the light to the opening's plane: lit if that meets a hole
  vec3 local = uToBeam * (p - uOrigin);
  float s = local.z * uLength;
  float lit = openAt(narrowed(local.xy, local.z))
    * step(0.0, s) * (1.0 - smoothstep(0.7 * uLength, uLength, s)) * smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.92, 1.0, t));
  // a flake turning in the light: dim mostly, now and then a flash
  float glint = pow(0.5 + 0.5 * sin(uTime * (0.5 + aSeed.y * 1.6) + aSeed.w * 80.0), 24.0);
  vShine = lit * edge * extra * (0.22 + 0.2 * aSeed.z + 1.6 * glint);
  vLocal = position.xy * 2.0;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  vShine *= smoothstep(0.08, 0.3, -mvPosition.z);
  mvPosition.xy += position.xy * (0.004 + 0.006 * aSeed.x) * uSize * uOwnSize * (1.0 + 0.5 * glint);
  gl_Position = vShine > 0.0 ? projectionMatrix * mvPosition : vec4(2.0, 2.0, 2.0, 1.0);
  #include <fog_vertex>
}`;

const DUST_FRAGMENT = `
uniform vec3 uColor;
uniform float uDust, uOpacity, uOwnOpacity;
varying vec2 vLocal;
varying float vShine;
#include <fog_pars_fragment>
void main() {
  float alpha = max(0.0, 1.0 - dot(vLocal, vLocal)) * vShine * uDust * uOpacity * uOwnOpacity;
  #ifdef USE_FOG
    alpha *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.35) * alpha, 1.0);
  #include <colorspace_fragment>
}`;

interface Dust {
  geometry: THREE.InstancedBufferGeometry;
  count: number;
  base: { value: number };
  stir: { value: number };
  stirAt: THREE.Vector3;
  origin: THREE.Vector3;
  toBeam: THREE.Matrix3;
  flare: number;
  // how far beside the shaft a body still stirs it (in widths of the shaft)
  pad: number;
}
const probe = new THREE.Vector3();

export function createSunBeams(scene: THREE.Scene, quality: number, mode: SunBeamMode = "slices") {
  // (the haze swirls only on the fuller settings: it reads the noise at every pixel of every slice)
  const swirling = quality >= 0.5;
  const noise = hazeNoise(), swirlLook = { value: 1 };
  const group = new THREE.Group();
  group.name = "sun-beams";
  scene.add(group);
  const half = createHalfShafts();
  const time = { value: 0 };
  // the map's factors, shared by every beam: changed without making them anew
  const strengthFactor = { value: 1 }, size = { value: 1 }, opacity = { value: 1 };
  let density = 1, enabled = true, layerShown = true;
  let dusts: Dust[] = [];
  // each beam's parts, for a game that hides those out of sight (see reveal)
  let parts: { x: number; z: number; level: number; meshes: THREE.Mesh[]; alpha: { value: number }; dust: { value: number }; full: [number, number] }[] = [];
  // where the passing bodies were a moment ago: one that is not there has moved
  let seen: SmokeBody[] | undefined;
  const apply = () => {
    group.visible = enabled && layerShown;
    for (const d of dusts) count(d);
  };
  // (twice as many while stirred)
  const count = (d: Dust) => {
    d.base.value = Math.round(d.count * density);
    d.geometry.instanceCount = d.base.value * (d.stir.value > 0 ? 2 : 1);
  };
  let owned: { dispose(): void }[] = [];
  let shownKey = "";
  const clear = () => {
    group.clear();
    half.scene.clear();
    for (const thing of owned) thing.dispose();
    owned = [];
    dusts = [];
    parts = [];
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
      const own = beam.strength === undefined ? bright : Math.min(2, Math.sqrt(beam.strength));
      let mask = textures.get(beam.mask);
      if (!mask) {
        mask = new THREE.DataTexture(beam.mask.map((solid) => solid * 255), SKY_MASK, SKY_MASK, THREE.RedFormat);
        mask.minFilter = mask.magFilter = THREE.LinearFilter;
        mask.needsUpdate = true;
        textures.set(beam.mask, mask);
        owned.push(mask);
      }
      // (a placed shaft: see VOLUME in the shader)
      const volume = beam.shape !== undefined;
      const flare = beam.flare ?? 0;
      const corners = [0, 1].flatMap((end) => {
        const half = 0.5 * (1 + flare * end);
        return [-half, half].flatMap((s) => [-half, half].map((t) => new THREE.Vector3(...beam.origin.map((v, i) =>
          v + beam.u[i] * (0.5 + s) + beam.v[i] * (0.5 + t) + beam.direction[i] * beam.length * end) as [number, number, number])));
      });
      const deep = volume ? Math.max(beam.length, Math.hypot(...beam.u) * (1 + flare)) : beam.length;
      const cap = volume ? MAX_VOLUME_SLICES : MAX_SLICES;
      const slices = Math.max(volume ? 14 : 6, Math.round(Math.min(cap, deep / SLICE_STEP) * Math.max(0.5, quality)));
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
        uFlare: { value: beam.flare ?? 0 },
        uShape: { value: beam.shape === "round" ? 1 : beam.shape === "rect" ? 2 : 0 },
        uNoise: { value: noise },
        uSwirl: { value: beam.swirl ?? 1 },
        uSwirlLook: swirlLook,
        uSize: size,
        uOpacity: opacity,
        uOwnSize: { value: beam.dustSize ?? 1 },
        uOwnOpacity: { value: beam.dustOpacity ?? 1 },
        uDrift: { value: new THREE.Vector3(...(beam.drift ?? [0, 0, 0])) },
        uStir: { value: 0 },
        uStirAt: { value: new THREE.Vector3() },
        uBase: { value: 0 },
        uFloor: { value: beam.floor },
        uSlices: { value: slices },
        uBox: { value: 0.5 * (1 + Math.max(0, flare)) },
        uCorners: { value: corners },
        uToBeam: { value: new THREE.Matrix3().set(
          beam.u[0], beam.v[0], beam.direction[0] * beam.length,
          beam.u[1], beam.v[1], beam.direction[1] * beam.length,
          beam.u[2], beam.v[2], beam.direction[2] * beam.length,
        ).invert() },
        ...half.uniforms,
        uColor: { value: new THREE.Color(beam.color ?? color) },
        // (the same glow however many slices make it up)
        uAlpha: { value: volume ? 0.6 * own : 0.16 * own * beam.clear * Math.min(1.5, beam.length) / slices },
        uDust: { value: 0.55 * (beam.strength === undefined ? bright : 1) * beam.clear },
      };
      const material = (vertexShader: string, fragmentShader: string, side: THREE.Side = THREE.DoubleSide) => {
        const made = new THREE.ShaderMaterial({
          uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: true,
          blending: THREE.AdditiveBlending, side, depthTest: vertexShader !== SLICE_VERTEX && vertexShader !== MARCH_VERTEX,
          defines: { STEPS: raymarchSteps(quality), ...(swirling ? { SWIRL: "" } : {}), ...(volume ? { VOLUME: "" } : {}) },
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
      // (ray march: the box of the beam, in the world: its far faces are what is drawn, seen from in or out)
      const marchBox = () => {
        const reach = 0.5 * (1 + Math.max(0, flare));
        const box = new THREE.BoxGeometry(2 * reach, 2 * reach, 1).translate(0.5, 0.5, 0.5);
        const u = new THREE.Vector3(...beam.u), v = new THREE.Vector3(...beam.v), w = new THREE.Vector3(...beam.direction).multiplyScalar(beam.length);
        box.applyMatrix4(new THREE.Matrix4().makeBasis(u, v, w).setPosition(new THREE.Vector3(...beam.origin)));
        owned.push(box);
        // (a mirrored space turns the faces inside out)
        return new THREE.Mesh(box, material(MARCH_VERTEX, MARCH_FRAGMENT, u.clone().cross(v).dot(w) > 0 ? THREE.BackSide : THREE.FrontSide));
      };
      const shaft = mode === "raymarch" ? marchBox() : new THREE.Mesh(
        quad(0.5, { aAt: new THREE.InstancedBufferAttribute(Float32Array.from({ length: slices }, (_, i) => (i + 0.5) / slices), 1) }, slices),
        material(SLICE_VERTEX, SLICE_FRAGMENT),
      );

      const across = Math.hypot(...beam.u), down = Math.hypot(...beam.v);
      const openArea = beam.holes.length / (SKY_MASK * SKY_MASK * beam.rect[2] * beam.rect[3]) * across * down;
      const wanted = Math.min(MAX_DUST, openArea * beam.length * (1 + (beam.flare ?? 0)) * DUST * (beam.dust ?? 1));
      const count = wanted > 0 ? Math.max(1, Math.round(wanted * quality)) : 0;
      let seed = 7919 * (index + 1);
      const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
      const most = count * DENSITY_LIMIT * 2;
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
      dusts.push({
        geometry: dust.geometry as THREE.InstancedBufferGeometry, count,
        base: uniforms.uBase, stir: uniforms.uStir, stirAt: uniforms.uStirAt.value,
        origin: uniforms.uOrigin.value, toBeam: uniforms.uToBeam.value, flare,
        pad: 0.3 / Math.max(0.1, Math.min(across, down)),
      });
      for (const mesh of [shaft, dust]) {
        mesh.frustumCulled = false;
        mesh.raycast = () => {};
      }
      parts.push({
        x: beam.origin[0] + (beam.u[0] + beam.v[0]) / 2, z: beam.origin[2] + (beam.u[2] + beam.v[2]) / 2, level: 1,
        meshes: [shaft, dust], alpha: uniforms.uAlpha, dust: uniforms.uDust, full: [uniforms.uAlpha.value, uniforms.uDust.value],
      });
      half.scene.add(shaft);
      group.add(dust);
      shaft.onBeforeRender = () => { time.value = (performance.now() / 1000) % 10000; };
    });
    // (the shafts' stand-in among the scene's own things)
    if (beams.length) group.add(half.mesh);
    apply();
  }

  return {
    set,
    setVisible(visible: boolean) { layerShown = visible; apply(); },
    // (each frame)
    setLook(look: SunBeamLook) {
      strengthFactor.value = look.sunBeamStrength;
      swirlLook.value = look.sunBeamSwirl;
      size.value = look.sunDustSize;
      opacity.value = look.sunDustOpacity;
      if (enabled === look.sunBeams && density === look.sunDustDensity) return;
      enabled = look.sunBeams;
      density = Math.min(DENSITY_LIMIT, Math.max(0, look.sunDustDensity));
      apply();
    },
    // (each frame, only in a game with its own fog of war) fades the shafts in and out with the cells they start in
    reveal(lit: (x: number, z: number) => boolean, dt: number) {
      for (const p of parts) {
        const goal = lit(Math.round(p.x), Math.round(p.z)) ? 1 : 0;
        if (p.level === goal) continue;
        p.level = Math.abs(goal - p.level) < 0.02 ? goal : p.level + (goal - p.level) * (1 - Math.exp(-dt / 0.12));
        p.alpha.value = p.full[0] * p.level;
        p.dust.value = p.full[1] * p.level;
        for (const mesh of p.meshes) mesh.visible = p.level > 0;
      }
    },
    // (each frame) what moves through a shaft stirs its dust up; it settles again in a few seconds
    stir(bodies: readonly SmokeBody[], dt: number) {
      const moved = bodies.filter((b) => seen && !seen.some((s) => Math.hypot(s.x - b.x, s.bottom - b.bottom, s.z - b.z) < 0.003));
      seen = bodies.map((b) => ({ ...b }));
      for (const d of dusts) {
        let hit = false;
        for (const b of moved) {
          for (const y of [b.bottom, (b.bottom + b.top) / 2, b.top]) {
            probe.set(b.x, y, b.z).sub(d.origin).applyMatrix3(d.toBeam);
            const reach = 0.5 * (1 + d.flare * probe.z) + d.pad;
            if (probe.z < -0.15 || probe.z > 1.15 || Math.abs(probe.x - 0.5) > reach || Math.abs(probe.y - 0.5) > reach) continue;
            hit = true;
            d.stirAt.set(b.x, y, b.z);
            break;
          }
          if (hit) break;
        }
        const was = d.stir.value;
        d.stir.value = hit ? Math.min(1, was + dt * 5) : was < 0.02 ? 0 : was * Math.exp(-dt / 1.5);
        if ((was > 0) !== (d.stir.value > 0)) count(d);
      }
    },
    dispose() { clear(); half.dispose(); noise.dispose(); scene.remove(group); },
  };
}

export type SunBeams = ReturnType<typeof createSunBeams>;
