import * as THREE from "three";
import { airFaceKey, type Vent } from "../../game/airRooms";
import { FORCE_DEFAULTS, type Force } from "../../game/forces";
import { DIR_VECTOR } from "../../game/movement";
import { createAirRush } from "../../audio/airRush";
import type { Blocked } from "../../audio/soundField";

const PARTICLES_PER_VENT = 320;
const MAX_PARTICLES = 4096;
const MIN_AIR = 0.02;

type Profile = {
  rgb: Float32Array;
  alpha: Float32Array;
  size: Float32Array;
  cutoff: Float32Array;
  across: Float32Array;
  up: Float32Array;
  speed: Float32Array;
  phase: Float32Array;
};

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildProfile(count: number): Profile {
  const random = mulberry32(0x5eed1234);
  const profile: Profile = {
    rgb: new Float32Array(count * 3),
    alpha: new Float32Array(count),
    size: new Float32Array(count),
    cutoff: new Float32Array(count),
    across: new Float32Array(count),
    up: new Float32Array(count),
    speed: new Float32Array(count),
    phase: new Float32Array(count),
  };
  for (let i = 0; i < count; i++) {
    const debris = random() < 0.22;
    const bright = 0.78 + random() * 0.22;
    if (debris) {
      const shade = (0.24 + random() * 0.12) * bright;
      profile.rgb[i * 3] = shade;
      profile.rgb[i * 3 + 1] = shade;
      profile.rgb[i * 3 + 2] = shade * 1.05;
      profile.alpha[i] = 0.55 + random() * 0.3;
    } else {
      profile.rgb[i * 3] = (0.52 + random() * 0.1) * bright;
      profile.rgb[i * 3 + 1] = (0.62 + random() * 0.08) * bright;
      profile.rgb[i * 3 + 2] = (0.73 + random() * 0.07) * bright;
      profile.alpha[i] = 0.3 + random() * 0.25;
    }
    profile.size[i] = 0.014 + Math.pow(random(), 1.6) * 0.04;
    profile.cutoff[i] = random();
    profile.across[i] = random() * 2 - 1;
    profile.up[i] = random() * 2 - 1;
    profile.speed[i] = 0.72 + random() * 0.56;
    profile.phase[i] = (i * 0.6180339887 + random() * 0.13) % 1;
  }
  return profile;
}

const PROFILE = buildProfile(PARTICLES_PER_VENT);

function makeMaterial() {
  const material = new THREE.PointsMaterial({
    size: 1,
    vertexColors: true,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: THREE.NormalBlending,
    fog: true,
    sizeAttenuation: true,
  });
  material.customProgramCacheKey = () => "venting-soft-points";
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aSize;")
      .replace("gl_PointSize = size;", "gl_PointSize = size * aSize;");
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
{
  float d = length(gl_PointCoord - vec2(0.5));
  float soft = 1.0 - smoothstep(0.0, 0.5, d);
  diffuseColor.a *= soft * soft;
  if (diffuseColor.a < 0.002) discard;
}`,
    );
  };
  return material;
}

export function createVenting(group: THREE.Group, wallHeight: number, blocked: Blocked) {
  const rush = createAirRush(blocked);
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 4);
  const sizes = new Float32Array(MAX_PARTICLES);
  const geometry = new THREE.BufferGeometry();
  const positionAttr = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  const colorAttr = new THREE.BufferAttribute(colors, 4).setUsage(THREE.DynamicDrawUsage);
  const sizeAttr = new THREE.BufferAttribute(sizes, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", positionAttr);
  geometry.setAttribute("color", colorAttr);
  geometry.setAttribute("aSize", sizeAttr);
  geometry.setDrawRange(0, 0);
  const material = makeMaterial();
  const mesh = new THREE.Points(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  group.add(mesh);
  const forces: Force[] = [];
  let time = 0;

  return {
    update(vents: readonly Vent[], dt: number) {
      time += dt;
      let count = 0;
      forces.length = 0;
      const perVent = Math.min(PARTICLES_PER_VENT, Math.floor(MAX_PARTICLES / Math.max(1, vents.length)));
      for (const vent of vents) {
        const { cell, side, height, area, air } = vent;
        const direction = DIR_VECTOR[side];
        const x = cell.x + direction.x * 0.51;
        const y = height * wallHeight;
        const z = cell.y + direction.y * 0.51;
        forces.push({ ...FORCE_DEFAULTS, x, y, z, pull: 2 * air });
        // Use the room side of the panel so the hull doesn't occlude its own sound.
        const panel = Math.round(height * 100);
        rush.vent(`${airFaceKey(cell, side)},${panel}`,
          { x: x - direction.x * 0.08, y, z: z - direction.y * 0.08 }, air);
        if (air <= MIN_AIR) continue;
        const airScale = Math.min(1, air * 1.25);
        const speedBase = 0.55 + 1.15 * air;
        const ventPhase = ((cell.x * 0.37 + cell.y * 0.61 + side.charCodeAt(0) * 0.017) % 1 + 1) % 1;
        const upReach = Math.min(0.3, area * wallHeight * 0.22);
        for (let i = 0; i < perVent && count < MAX_PARTICLES; i++) {
          if (PROFILE.cutoff[i] > airScale) continue;
          const phase = (time * speedBase * PROFILE.speed[i] + ventPhase + PROFILE.phase[i]) % 1;
          const along = -1.0 + Math.pow(phase, 1.6) * 1.18;
          const spread = 0.36 * (1 - 0.55 * phase);
          const across = PROFILE.across[i] * spread;
          const up = PROFILE.up[i] * upReach * (1 - 0.35 * phase);
          const fade = Math.min(1, phase / 0.14, (1 - phase) / 0.24);
          const alpha = PROFILE.alpha[i] * fade * (0.25 + 0.75 * airScale);
          positionAttr.setXYZ(count,
            x + direction.x * along + direction.y * across,
            y + up,
            z + direction.y * along - direction.x * across);
          colorAttr.setXYZW(count,
            PROFILE.rgb[i * 3], PROFILE.rgb[i * 3 + 1], PROFILE.rgb[i * 3 + 2], alpha);
          sizeAttr.setX(count, PROFILE.size[i]);
          count++;
        }
      }
      rush.endFrame();
      mesh.visible = count > 0;
      geometry.setDrawRange(0, count);
      if (count) {
        positionAttr.needsUpdate = true;
        colorAttr.needsUpdate = true;
        sizeAttr.needsUpdate = true;
      }
      return forces;
    },
    dispose() {
      rush.dispose();
      group.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
