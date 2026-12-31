import { RIM_LIGHT, RIM_LIGHT_CUBE_GLSL, RIM_LIGHT_GLSL } from "./rimLight";
import { createWeatherUniforms, useWeatherSurface, type WeatherUniforms } from "./weather";
import * as THREE from "three";
import { ACCENT_GLSL, ACCENT_UNIFORMS } from "./accent";
import { REFLECTION_PROBE_GLSL, type PackedReflectionProbe } from "./reflectionProbe";
import { cellAt, ceilingHeight, floorHeight } from "../game/mapGeometry";
import { clearLine, SKY_CEILING, type LightBakeMap } from "./bakeOcclusion";
import { beamLightAt } from "../game/beams";
import { occludersOf } from "./bakeOccluders";
import { gridPerCell, samplesPerHeight } from "./lightGridDensity";
import { AMBIENT_SHARE, createSkyBake, SKY_MASK_ZENITH, skyMaskBit, type SkyLight } from "./skyBake";
import { lightningVector } from "./lightningDirections";
import type { LightSpec } from "../game/lights";

export { type LightBakeMap } from "./bakeOcclusion";
export { propCastsBakedShadow } from "./bakeOccluders";

// Baked lighting: a deck's static lights summed up once, on a grid of sample
// points through its rooms (an irradiance volume, like Quake's light grid),
// which every lit material looks up by its world position (see
// useLightGrid). Any number of lights costs the same to draw; the few real
// three.js lights are left for what moves - muzzle flashes, sparks.
//
// Each sample holds the light arriving from six directions (+x, -x, +y, -y,
// +z, -z - an "ambient cube"), so a surface facing a lamp is lit and one
// facing away isn't. A lamp reaches a sample only past no wall, floor or
// ceiling (a march along the line between them on the grid), and falls off
// with distance as a three.js point light does (decay 2, cut off at its
// range). Samples inside walls take their nearest room sample's light, so
// the trilinear lookup at a wall's surface doesn't blend in darkness - nor
// light from the room on the wall's other side.

// samples per cell across (default), and per wall height up (per sample
// across: the same spacing up as across, at least 4 per wall height)
export const GRID_PER_CELL = 3;
// How a sample keeps its light:
// - cube: from six directions (an ambient cube) - smooth, but light from
//   one lamp spreads over the directions around it
// - directional: the direction most of it comes from, how much comes from
//   there, and the rest as ambient (as Quake 3's light grid) - the shader
//   treats the main part as a real light, highlights on metal included
export type LightGridMode = "cube" | "directional";

export interface LightGridData {
  // samples along x (columns), z (rows) and y (up)
  nx: number;
  nz: number;
  ny: number;
  // world position of the grid's corner (sample edges, not centers), and its
  // extent (world units)
  min: THREE.Vector3;
  size: THREE.Vector3;
  // cube: the six directions' light, RGB per sample: [+x, -x, +y, -y, +z,
  // -z]; directional: [ambient RGB, main light RGB, its direction XYZ]
  faces: Float32Array[];
  mode: LightGridMode;
  // per sample, which way it sees the sky (see skyBake.ts SKY_MASK_ZENITH, skyMaskBit); none: no sky baked
  sky?: Uint8Array;
  // the lightning directions the mask's bits 1-4 stand for (world, unit, y up)
  lightning?: [number, number, number][];
}

// packed: the zenith bit as face 0's alpha (1: the sky straight up, 0: a roof - blended between samples, so soft),
// and the four lightning bits as `skyMask`'s RGBA (bytes, 255: seen)
type PackedLightGrid = Omit<LightGridData, "faces" | "sky"> & { faces: Uint16Array[]; skyMask?: Uint8Array };

// (a shaft of strength 1 lights what it falls on about as a bulb does from half a cell)
const SPOT_GAIN = 3;
export function packLightGrid(grid: LightGridData, ambientOnly = false): PackedLightGrid {
  const { sky, ...rest } = grid;
  const one = THREE.DataUtils.toHalfFloat(1);
  const zero = THREE.DataUtils.toHalfFloat(0);
  const faces = (ambientOnly ? grid.faces.slice(0, 1) : grid.faces).map((face, a) => {
    const rgba = new Uint16Array((face.length / 3) * 4);
    for (let n = 0; n < face.length / 3; n++) {
      rgba[n * 4] = THREE.DataUtils.toHalfFloat(face[n * 3]);
      rgba[n * 4 + 1] = THREE.DataUtils.toHalfFloat(face[n * 3 + 1]);
      rgba[n * 4 + 2] = THREE.DataUtils.toHalfFloat(face[n * 3 + 2]);
      rgba[n * 4 + 3] = a === 0 && sky ? (sky[n] & SKY_MASK_ZENITH ? one : zero) : one;
    }
    return rgba;
  });
  let skyMask: Uint8Array | undefined;
  if (sky && !ambientOnly && grid.lightning?.length) {
    skyMask = new Uint8Array(sky.length * 4);
    for (let n = 0; n < sky.length; n++) {
      for (let b = 0; b < 4; b++) skyMask[n * 4 + b] = sky[n] & skyMaskBit(b) ? 255 : 0;
    }
  }
  return { ...rest, faces, ...(skyMask && { skyMask }) };
}

const AXES: [number, number, number][] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

export function bakeLightGrid(
  map: LightBakeMap,
  lights: LightSpec[],
  wallHeight: number,
  // bounce: how strong the light bounced round corners is (see bounceLight;
  // 0: none - a room no light sees stays dark)
  options: { perCell?: number; mode?: LightGridMode; bounce?: number; sky?: SkyLight } = {},
): LightGridData {
  const mode = options.mode ?? "cube";
  let lo = Infinity;
  let hi = -Infinity;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (cellAt(map, x, y) === "wall") continue;
      lo = Math.min(lo, floorHeight(map, x, y));
      hi = Math.max(hi, ceilingHeight(map, x, y));
    }
  }
  if (!Number.isFinite(lo)) [lo, hi] = [0, 1];
  const wanted = options.perCell ?? GRID_PER_CELL;
  const perCell = gridPerCell(wanted, map.width, map.height, hi - lo);
  if (perCell < Math.round(wanted)) console.info(`Light grid: ${perCell} samples per cell instead of ${wanted} (the map is too big for more)`);
  const perHeight = samplesPerHeight(perCell);
  const { sky, bounce = 0 } = options;
  const hasSky = !!sky && (sky.intensity > 0 || sky.domeIntensity > 0) &&
    (!!map.skySurfaces?.some((mask) => mask & SKY_CEILING) || !!map.skyHoles || !!map.skyOpenings?.length);
  const occluders = occludersOf(map, hasSky);
  let roofTop = hi;
  if (hasSky) {
    for (const boxes of occluders.cells) {
      for (const box of boxes ?? []) {
        if (box.skyOnly) roofTop = Math.max(roofTop, box.skyMaxY ?? box.maxY);
      }
    }
  }
  const nx = map.width * perCell;
  const nz = map.height * perCell;
  const roomLayers = Math.max(2, Math.round((hi - lo) * perHeight) + 1);
  const step = 1 / perCell;
  // Add roof layers above the rooms without shifting the room probes.
  const stepY = (hi - lo) / (roomLayers - 1) || (roofTop > hi ? 1 / perHeight : 0);
  const ny = stepY ? Math.max(roomLayers, Math.ceil((roofTop - hi) / stepY) + roomLayers) : roomLayers;
  hi = lo + (ny - 1) * stepY;
  // sample centers: x, z in cells; y in wall heights
  const sx = (i: number) => -0.5 + (i + 0.5) * step;
  const sz = (k: number) => -0.5 + (k + 0.5) * step;
  const sy = (j: number) => lo + j * stepY;
  const index = (i: number, k: number, j: number) => i + k * nx + j * nx * nz;
  const count = nx * nz * ny;

  // where a sample stands in a room (its cell open, between its floor and
  // ceiling) - one inside a prop still counts: the prop's own surfaces read
  // it (see clearLine)
  const open = (x: number, y: number, z: number) => {
    const cx = Math.round(x);
    const cz = Math.round(z);
    if (cellAt(map, cx, cz) === "wall") return false;
    return y >= floorHeight(map, cx, cz) - 1e-3 && y <= ceilingHeight(map, cx, cz) + 1e-3;
  };
  const valid = new Uint8Array(count);
  for (let j = 0; j < ny; j++) {
    for (let k = 0; k < nz; k++) {
      for (let i = 0; i < nx; i++) if (open(sx(i), sy(j), sz(k))) valid[index(i, k, j)] = 1;
    }
  }

  const faces = (mode === "cube" ? AXES : AXES.slice(0, 3)).map(() => new Float32Array(count * 3));
  const color = new THREE.Color();
  // directional: the light's main direction per sample first (pass 0: the
  // brightness-weighted sum of where each light comes from), then how much
  // comes from along it and the rest (pass 1)
  const mainDir = mode === "directional" ? new Float32Array(count * 3) : null;
  const skyColor = hasSky && sky ? color.setHex(sky.color) : undefined;
  const skyBake = skyColor && sky ? createSkyBake(map, occluders, wallHeight, sky,
    [skyColor.r, skyColor.g, skyColor.b], faces, mainDir, bounce > 0) : undefined;
  const exterior = skyBake ? new Uint8Array(count) : undefined;
  if (skyBake && exterior) {
    for (let j = 0; j < ny; j++) {
      for (let k = 0; k < nz; k++) {
        for (let i = 0; i < nx; i++) {
          const n = index(i, k, j);
          if (skyBake.sample(n, sx(i), sy(j), sz(k), !!valid[n]) && !valid[n]) exterior[n] = 1;
        }
      }
    }
  }
  const passes = mode === "directional" ? [0, 1] : [1];
  for (const pass of passes) {
    for (const light of lights) {
      // an unsteady one is a real light instead (see lightEffects.ts)
      if (light.effect) continue;
      const lx = light.x;
      const lz = light.z;
      const ly = light.y;
      const lightCell = { x: Math.round(lx), z: Math.round(lz) };
      color.setHex(light.color);
      const range = light.range;
      // the samples within its range
      const i0 = Math.max(0, Math.floor((lx - range + 0.5) / step));
      const i1 = Math.min(nx - 1, Math.ceil((lx + range + 0.5) / step));
      const k0 = Math.max(0, Math.floor((lz - range + 0.5) / step));
      const k1 = Math.min(nz - 1, Math.ceil((lz + range + 0.5) / step));
      const rangeY = range / wallHeight;
      const j0 = Math.max(0, Math.floor((ly - rangeY - lo) / stepY));
      const j1 = Math.min(ny - 1, Math.ceil((ly + rangeY - lo) / stepY));
      for (let j = j0; j <= j1; j++) {
        for (let k = k0; k <= k1; k++) {
          for (let i = i0; i <= i1; i++) {
            const n = index(i, k, j);
            if (!valid[n]) continue;
            const px = sx(i);
            const pz = sz(k);
            const py = sy(j);
            // world offsets (y in world units)
            const dx = lx - px;
            const dy = (ly - py) * wallHeight;
            const dz = lz - pz;
            const d = Math.hypot(dx, dy, dz);
            if (d >= range || d < 1e-4) continue;
            if (!clearLine(map, occluders, px, py, pz, lx, ly, lz, lightCell)) continue;
            // three.js's point light falloff (decay 2, cut off at `distance`)
            const cut = Math.max(0, 1 - (d / range) ** 4);
            // (a shaft's light doesn't fade with distance as a bulb's: it is all in its shape)
            const atten = light.spot ? beamLightAt(light.spot, -dx, -dy, -dz) * light.intensity * SPOT_GAIN
              : (1 / Math.max(d * d, 0.01)) * cut * cut * light.intensity;
            if (atten <= 0) continue;
            if (mainDir) {
              const lum = atten * (0.3 * color.r + 0.59 * color.g + 0.11 * color.b);
              if (pass === 0) {
                mainDir[n * 3] += (lum * dx) / d;
                mainDir[n * 3 + 1] += (lum * dy) / d;
                mainDir[n * 3 + 2] += (lum * dz) / d;
                continue;
              }
              const mx = mainDir[n * 3];
              const my = mainDir[n * 3 + 1];
              const mz = mainDir[n * 3 + 2];
              const ml = Math.hypot(mx, my, mz) || 1;
              // how far it comes from along the main direction
              const w = Math.max(0, (mx * dx + my * dy + mz * dz) / (ml * d));
              const [amb, main] = faces;
              amb[n * 3] += color.r * atten * (1 - w) * AMBIENT_SHARE;
              amb[n * 3 + 1] += color.g * atten * (1 - w) * AMBIENT_SHARE;
              amb[n * 3 + 2] += color.b * atten * (1 - w) * AMBIENT_SHARE;
              main[n * 3] += color.r * atten * w;
              main[n * 3 + 1] += color.g * atten * w;
              main[n * 3 + 2] += color.b * atten * w;
              continue;
            }
            for (let a = 0; a < 6; a++) {
              const [ax, ay, az] = AXES[a];
              const cos = (ax * dx + ay * dy + az * dz) / d;
              if (cos <= 0) continue;
              const f = faces[a];
              f[n * 3] += color.r * atten * cos;
              f[n * 3 + 1] += color.g * atten * cos;
              f[n * 3 + 2] += color.b * atten * cos;
            }
          }
        }
      }
    }
  }
  skyBake?.applySun();

  // the light bounced round corners (see bounceLight), as ambient: on all
  // six sides of the cube, or the directional grid's ambient part
  if (bounce > 0) {
    const cellLight = bounceLight(map, lights);
    skyBake?.addBounce(cellLight, BOUNCE_STEPS, BOUNCE_FALLOFF);
    const W = map.width;
    const open = (x: number, z: number) => x >= 0 && z >= 0 && x < W && z < map.height && cellAt(map, x, z) !== "wall";
    const targets = mode === "cube" ? faces : [faces[0]];
    for (let k = 0; k < nz; k++) {
      for (let i = 0; i < nx; i++) {
        // Smooth from cell to cell (bilinear between the four nearest cell
        // centres), but only over cells this sample's own one opens onto -
        // never across a wall, nor diagonally round the end of one
        const px = sx(i);
        const pz = sz(k);
        const ox = Math.round(px);
        const oz = Math.round(pz);
        if (!open(ox, oz)) continue;
        const x0 = Math.floor(px);
        const z0 = Math.floor(pz);
        const fx = px - x0;
        const fz = pz - z0;
        let r = 0;
        let g = 0;
        let b = 0;
        let sum = 0;
        for (const [cx, cz, w] of [
          [x0, z0, (1 - fx) * (1 - fz)],
          [x0 + 1, z0, fx * (1 - fz)],
          [x0, z0 + 1, (1 - fx) * fz],
          [x0 + 1, z0 + 1, fx * fz],
        ]) {
          if (!open(cx, cz)) continue;
          if (cx !== ox && cz !== oz && !open(cx, oz) && !open(ox, cz)) continue;
          const c = (cz * W + cx) * 3;
          r += cellLight[c] * w;
          g += cellLight[c + 1] * w;
          b += cellLight[c + 2] * w;
          sum += w;
        }
        if (sum <= 0) continue;
        const s = (bounce * BOUNCE_SCALE) / sum;
        for (let j = 0; j < ny; j++) {
          const n = index(i, k, j);
          if (!valid[n]) continue;
          for (const f of targets) {
            f[n * 3] += r * s;
            f[n * 3 + 1] += g * s;
            f[n * 3 + 2] += b * s;
          }
        }
      }
    }
  }

  // directional: the main directions, normalized
  if (mainDir) {
    const dir = faces[2];
    for (let n = 0; n < count; n++) {
      const l = Math.hypot(mainDir[n * 3], mainDir[n * 3 + 1], mainDir[n * 3 + 2]);
      if (l < 1e-6) continue;
      dir[n * 3] = mainDir[n * 3] / l;
      dir[n * 3 + 1] = mainDir[n * 3 + 1] / l;
      dir[n * 3 + 2] = mainDir[n * 3 + 2] / l;
    }
  }

  const skyMask = skyBake?.mask;
  // Fill unsampled space from the nearest room or exterior probe.
  let frontier: number[] = [];
  const done = new Uint8Array(count);
  for (let n = 0; n < count; n++) {
    if (valid[n] || exterior?.[n]) {
      done[n] = 1;
      frontier.push(n);
    }
  }
  while (frontier.length) {
    const next: number[] = [];
    for (const n of frontier) {
      const i = n % nx;
      const k = Math.floor(n / nx) % nz;
      const j = Math.floor(n / (nx * nz));
      for (const [di, dk, dj] of [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ]) {
        const ii = i + di;
        const kk = k + dk;
        const jj = j + dj;
        if (ii < 0 || kk < 0 || jj < 0 || ii >= nx || kk >= nz || jj >= ny) continue;
        const m = index(ii, kk, jj);
        if (done[m]) continue;
        done[m] = 1;
        for (const f of faces) {
          f[m * 3] = f[n * 3];
          f[m * 3 + 1] = f[n * 3 + 1];
          f[m * 3 + 2] = f[n * 3 + 2];
        }
        if (skyMask) skyMask[m] = skyMask[n];
        next.push(m);
      }
    }
    frontier = next;
  }

  return {
    nx,
    nz,
    ny,
    min: new THREE.Vector3(-0.5, lo * wallHeight - (stepY * wallHeight) / 2, -0.5),
    size: new THREE.Vector3(map.width, (hi - lo + stepY) * wallHeight, map.height),
    faces,
    mode,
    ...(skyMask && { sky: skyMask }),
    ...(skyMask && sky?.lightning?.length && { lightning: sky.lightning.map(([az, el]) => lightningVector(az, el)) }),
  };
}

// Bounced light: a lamp's light doesn't stop where its rays do - it spills
// off the walls round the corner into the next room, dimmer with every cell
// it travels. A cheap stand-in for that: from each light's cell, a flood
// through the open cells (and doorways - the bake has the doors open), never
// through a wall, losing BOUNCE_FALLOFF of its strength per cell, for up to
// BOUNCE_STEPS cells. The sum per cell (RGB, row by row) - the bake spreads
// it over the cell's samples as ambient light.
// (an unsteady light's bounce is baked too, at its steady strength: the
// flicker of light that has bounced about is barely there anyway)
const BOUNCE_STEPS = 6;
const BOUNCE_FALLOFF = 0.55;
// how bright a lamp's bounce is in its own cell, at a bounce setting of 1
// (a part of its strength - most of it is the direct light)
const BOUNCE_SCALE = 0.12;

function bounceLight(map: LightBakeMap, lights: LightSpec[]): Float32Array {
  const W = map.width;
  const H = map.height;
  const out = new Float32Array(W * H * 3);
  const open = (x: number, z: number) => x >= 0 && z >= 0 && x < W && z < H && cellAt(map, x, z) !== "wall";
  const seen = new Int32Array(W * H).fill(-1);
  const color = new THREE.Color();
  lights.forEach((light, li) => {
    // its cell - or, for one sitting in a wall (a window's), the open cell
    // beside it nearest to it
    let sx = Math.round(light.x);
    let sz = Math.round(light.z);
    if (!open(sx, sz)) {
      let best = Infinity;
      let found: [number, number] | null = null;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const d = Math.hypot(sx + dx - light.x, sz + dz - light.z);
        if (open(sx + dx, sz + dz) && d < best) [best, found] = [d, [sx + dx, sz + dz]];
      }
      if (!found) return;
      [sx, sz] = found;
    }
    color.setHex(light.color);
    let frontier = [sz * W + sx];
    seen[sz * W + sx] = li;
    let strength = light.intensity;
    for (let step = 0; step <= BOUNCE_STEPS && frontier.length; step++) {
      const next: number[] = [];
      for (const c of frontier) {
        out[c * 3] += color.r * strength;
        out[c * 3 + 1] += color.g * strength;
        out[c * 3 + 2] += color.b * strength;
        const x = c % W;
        const z = (c - x) / W;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const m = (z + dz) * W + x + dx;
          if (!open(x + dx, z + dz) || seen[m] === li) continue;
          seen[m] = li;
          next.push(m);
        }
      }
      frontier = next;
      strength *= BOUNCE_FALLOFF;
    }
  });
  return out;
}

// The shared uniforms every lit material reads the grid through (one set per
// scene: a new bake swaps their values).
export interface LightGridUniforms {
  reflectionReady: boolean;
  reflectionStrength: { value: number };
  reflectionMin: { value: THREE.Vector3 };
  reflectionSize: { value: THREE.Vector3 };
  weather: WeatherUniforms;
  // false on a closed deck (no weather, no lightning): its materials leave those two samplers out. A surface with
  // relief AO, a glow and a reflection was one over the 16 a shader may have, and drew nothing
  openSky: boolean;
  faces: { value: THREE.Data3DTexture }[];
  min: { value: THREE.Vector3 };
  size: { value: THREE.Vector3 };
  // 0: off (the old way: every map light real); else its brightness
  scale: { value: number };
  // 0: cube, 1: directional (see LightGridMode)
  mode: { value: number };
  // directional: 1 when the ambient part comes from a grid of its own - a
  // coarser one, whose blur spreads a lit room's light into the cells
  // around it while the main part keeps the fine grid's sharp shadows (its
  // texture in faces[3]); and where that grid lies
  split: { value: number };
  min2: { value: THREE.Vector3 };
  size2: { value: THREE.Vector3 };
  // The real lights' reach (see createLightReach): per map cell, a bit per
  // pooled light that can see into it; a light tagged as pooled (see
  // POOL_DECAY_TAG) lights a surface only in a cell whose bit it has.
  // reachOn 0: no reach set, every light lights everything (as three.js does)
  reach: { value: THREE.DataTexture };
  reachOn: { value: number };
  // Lightning (see lightning.ts): the bake's sky mask for the four flash directions (RGBA: directions 1-4; the
  // zenith is face 0's alpha), the flash now (0: none - the shader skips it all), which direction (1-4) and its
  // vector; `lightningDirs`: the bake's four directions (empty: none baked - no sky)
  sky: { value: THREE.Data3DTexture };
  lightningFlash: { value: number };
  lightningDir: { value: THREE.Vector3 };
  lightningIndex: { value: number };
  lightningDirs: THREE.Vector3[];
}

// Real lights (three.js PointLights) have no shadows - a shadow map per light
// is too dear on a phone - so one would light the far side of a wall as well
// as its own: a torch in the next room lights a dead end's back wall and
// floor through it. Instead each pooled light carries a list of the cells it
// can see (a sight test over the map grid, walls and shut doors blocking),
// and lights nothing outside them. The shader needs to know which light is
// which: a pooled light's decay is POOL_DECAY (three.js's usual 2) plus its
// slot number plus one, times POOL_DECAY_TAG - too little to see in its
// falloff (about 1% at most, at the far end of its range), and every other
// light (decay exactly 2: the headlamp, the lift shaft's) is left alone.
export const POOL_DECAY = 2;
export const POOL_DECAY_TAG = 0.001;
// how far out from a wall its cell is looked up: past the relief's bumps, so
// a wall's face counts in the cell in front of it, not the wall's
const REACH_PROBE = 0.15;

// the texture a pool's reach is kept in: two bytes per map cell, row by row. The first has bit k for slot k (up to
// 8 slots); the second is how much of the light there is shown (see cellReveal.ts; 255: all of it) - here rather
// than in a texture of its own, as the materials are short of samplers
export const REACH_BYTES = 2;
export function createLightReach(width: number, height: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(Uint8Array.from({ length: width * height * REACH_BYTES }, (_, i) => (i % REACH_BYTES ? 255 : 0)), width, height, THREE.RGFormat, THREE.UnsignedByteType);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

export function createLightGridUniforms(openSky = true): LightGridUniforms {
  const empty = () => {
    const tex = new THREE.Data3DTexture(new Uint16Array(4), 1, 1, 1);
    tex.format = THREE.RGBAFormat;
    tex.type = THREE.HalfFloatType;
    tex.needsUpdate = true;
    return tex;
  };
  return {
    weather: createWeatherUniforms(),
    openSky,
    reflectionReady: false,
    reflectionStrength: { value: 0 },
    reflectionMin: { value: new THREE.Vector3() },
    reflectionSize: { value: new THREE.Vector3(1, 1, 1) },
    faces: AXES.map(() => ({ value: empty() })),
    min: { value: new THREE.Vector3() },
    size: { value: new THREE.Vector3(1, 1, 1) },
    scale: { value: 0 },
    mode: { value: 0 },
    split: { value: 0 },
    min2: { value: new THREE.Vector3() },
    size2: { value: new THREE.Vector3(1, 1, 1) },
    reach: { value: createLightReach(1, 1) },
    reachOn: { value: 0 },
    sky: { value: emptySkyMask() },
    lightningFlash: { value: 0 },
    lightningDir: { value: new THREE.Vector3(0, 1, 0) },
    lightningIndex: { value: 1 },
    lightningDirs: [],
  };
}

function emptySkyMask() {
  const tex = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.needsUpdate = true;
  return tex;
}

// puts a bake into the uniforms (the old textures freed); `ambient`: a
// coarser directional bake to take the ambient part from (see
// LightGridUniforms.split)
export function setLightGrid(uniforms: LightGridUniforms, data: PackedLightGrid, ambient?: PackedLightGrid, reflection?: PackedReflectionProbe) {
  const put = (rgba: Uint16Array, a: number, grid: Pick<PackedLightGrid, "nx" | "ny" | "nz">) => {
    const tex = new THREE.Data3DTexture(rgba, grid.nx, grid.nz, grid.ny);
    tex.format = THREE.RGBAFormat;
    tex.type = THREE.HalfFloatType;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    uniforms.faces[a].value.dispose();
    uniforms.faces[a].value = tex;
  };
  data.faces.forEach((f, a) => put(f, a, data));
  uniforms.min.value.copy(data.min);
  uniforms.size.value.copy(data.size);
  uniforms.mode.value = data.mode === "directional" ? 1 : 0;
  const split = data.mode === "directional" && ambient?.mode === "directional";
  uniforms.split.value = split ? 1 : 0;
  if (split) {
    put(ambient.faces[0], 3, ambient);
    uniforms.min2.value.copy(ambient.min);
    uniforms.size2.value.copy(ambient.size);
  }
  if (reflection) {
    reflection.faces.forEach((face, index) => put(face, 4 + index, reflection));
    const { min, size } = reflection;
    uniforms.reflectionMin.value.set(min.x, min.y, min.z);
    uniforms.reflectionSize.value.set(size.x, size.y, size.z);
  } else if (uniforms.reflectionReady && data.mode === "directional") {
    for (const index of [4, 5]) put(new Uint16Array(4), index, { nx: 1, ny: 1, nz: 1 });
  }
  uniforms.reflectionReady = !!reflection;
  let sky = emptySkyMask();
  if (data.skyMask) {
    sky = new THREE.Data3DTexture(data.skyMask, data.nx, data.nz, data.ny);
    sky.format = THREE.RGBAFormat;
    sky.type = THREE.UnsignedByteType;
    sky.minFilter = sky.magFilter = THREE.LinearFilter;
    sky.wrapS = sky.wrapT = sky.wrapR = THREE.ClampToEdgeWrapping;
    sky.unpackAlignment = 1;
    sky.needsUpdate = true;
  }
  uniforms.sky.value.dispose();
  uniforms.sky.value = sky;
  uniforms.lightningDirs = (data.skyMask && data.lightning ? data.lightning : []).map(([x, y, z]) => new THREE.Vector3(x, y, z));
  // (rain wets what sees the sky straight up: the baked zenith bit, soft between samples, when there is one)
  uniforms.weather.uWeatherSkyMask.value = data.skyMask ? 1 : 0;
}

export function disposeLightGrid(uniforms: LightGridUniforms) {
  uniforms.weather.uWeatherColumns.value.dispose();
  for (const f of uniforms.faces) f.value.dispose();
  uniforms.reach.value.dispose();
  uniforms.sky.value.dispose();
}

// three.js's point light loop, each light's contribution cut to its reach
// (see LightGridUniforms.reach) - `lgReachBits` is the fragment's cell's
const LIGHTS_BEGIN_REACHED = THREE.ShaderChunk.lights_fragment_begin.replace(
  "getPointLightInfo( pointLight, geometryPosition, directLight );",
  "getPointLightInfo( pointLight, geometryPosition, directLight );\n\t\tdirectLight.color *= lgReached( pointLight.decay, lgReachBits );",
);

// the same with the outline's share of each light (see rimLight.ts)
const LIGHTS_BEGIN_RIM = `#ifdef RIM_LIGHT
if (uRimLight > 0.0) rimBegin(tbn, nonPerturbedNormal);
#endif
` + LIGHTS_BEGIN_REACHED.replace("lgReached( pointLight.decay, lgReachBits );", `$&
#ifdef RIM_LIGHT
		if (uRimLight > 0.0) rimBy(directLight.direction, directLight.color);
#endif`);
// (mostly the light's colour, a little of the figure's own)
const RIM_END = `
#ifdef RIM_LIGHT
reflectedLight.directSpecular += rimSum * uRimLight * (0.12 + 0.3 * diffuseColor.rgb);
#endif`;

// how strongly the grid's light shows in the reflections (see useLightGrid)
const SHEEN = 0.9;
// a full flash's white light from its direction, and the share of it every probe that sees some sky gets as ambient
const LIGHTNING_STRENGTH = 4;
const LIGHTNING_AMBIENT = 0.25;

// Makes a lit (standard) material read the grid: its light at the surface
// (a little in front of it), from the directions its normal faces, added to
// the ambient light - so the AO map shades it too. Keeps whatever the
// material's own onBeforeCompile does.
const FULL_PROBE_REFLECTION = { value: 1 };

export function useLightGrid(material: THREE.Material, uniforms: LightGridUniforms, reflectionMask = FULL_PROBE_REFLECTION) {
  if (!(material as THREE.MeshStandardMaterial).isMeshStandardMaterial || material.userData.lightGrid) return;
  material.userData.lightGrid = true;
  const { openSky } = uniforms;
  if (openSky) useWeatherSurface(material, uniforms.weather);
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  // (the ship's livery only on the deck's own surfaces - its walls, floors,
  // ceilings, doors: those ask for it; props, decals and actors keep their
  // colours)
  const accent = material.userData.accent === true;
  // (and its glow too, unless it's a light's own colour)
  const accentGlow = accent && material.userData.accentGlow !== false;
  const rim = material.userData.rimLight === true;
  material.customProgramCacheKey = () => `${previousKey}|light-grid-reveal-lightning${openSky ? "" : "|closed"}${accent ? "" : "|no-accent"}${accentGlow ? "" : "|no-accent-glow"}${rim ? "|rim" : ""}`;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    uniforms.faces.forEach((f, a) => (shader.uniforms[`uLgFace${a}`] = f));
    if (rim) shader.uniforms.uRimLight = RIM_LIGHT;
    shader.uniforms.uLgMin = uniforms.min;
    shader.uniforms.uLgSize = uniforms.size;
    shader.uniforms.uLgScale = uniforms.scale;
    shader.uniforms.uLgMode = uniforms.mode;
    shader.uniforms.uLgSplit = uniforms.split;
    shader.uniforms.uLgReflectionStrength = uniforms.reflectionStrength;
    shader.uniforms.uLgReflectionMask = reflectionMask;
    shader.uniforms.uLgReflectionMin = uniforms.reflectionMin;
    shader.uniforms.uLgReflectionSize = uniforms.reflectionSize;
    shader.uniforms.uLgMin2 = uniforms.min2;
    shader.uniforms.uLgSize2 = uniforms.size2;
    shader.uniforms.uLgReach = uniforms.reach;
    shader.uniforms.uLgReachOn = uniforms.reachOn;
    shader.uniforms.uLgSky = uniforms.sky;
    shader.uniforms.uLightningFlash = uniforms.lightningFlash;
    shader.uniforms.uLightningDir = uniforms.lightningDir;
    shader.uniforms.uLightningIndex = uniforms.lightningIndex;
    // the ship's accent color (see accent.ts)
    // (the set's own, if it has one - see ownAccentUniforms)
    Object.assign(shader.uniforms, material.userData.accentUniforms ?? ACCENT_UNIFORMS);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLgWorld;")
      .replace("#include <project_vertex>", `#include <project_vertex>
vec4 lgWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  lgWorld = instanceMatrix * lgWorld;
#endif
vLgWorld = (modelMatrix * lgWorld).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vLgWorld;
uniform highp sampler3D uLgFace0;
uniform highp sampler3D uLgFace1;
uniform highp sampler3D uLgFace2;
uniform highp sampler3D uLgFace3;
uniform highp sampler3D uLgFace4;
uniform highp sampler3D uLgFace5;
${REFLECTION_PROBE_GLSL}
uniform float uLgReflectionMask;
uniform vec3 uLgMin;
uniform vec3 uLgSize;
uniform float uLgScale;
uniform float uLgMode;
uniform float uLgSplit;
uniform vec3 uLgMin2;
uniform vec3 uLgSize2;
uniform highp sampler2D uLgReach;
uniform float uLgReachOn;
${openSky ? "uniform highp sampler3D uLgSky;" : ""}
uniform float uLightningFlash;
uniform vec3 uLightningDir;
uniform float uLightningIndex;
${ACCENT_GLSL}
// whether a point light reaches this fragment's cell: a pooled one (tagged
// by its decay) only if the cell's bit for its slot is set
float lgReached(float decay, int bits) {
  int slot = int(floor((decay - ${POOL_DECAY.toFixed(1)}) / ${POOL_DECAY_TAG} + 0.5)) - 1;
  if (slot < 0 || slot > 7) return 1.0;
  return float((bits >> slot) & 1);
}
#define LG_SHEEN ${SHEEN.toFixed(2)}
// the light arriving at a grid point from direction d (an ambient cube)
vec3 lgCube(vec3 d, vec3 uvw) {
  vec3 d2 = d * d;
  return d2.x * (d.x > 0.0 ? texture(uLgFace0, uvw).rgb : texture(uLgFace1, uvw).rgb) +
    d2.y * (d.y > 0.0 ? texture(uLgFace2, uvw).rgb : texture(uLgFace3, uvw).rgb) +
    d2.z * (d.z > 0.0 ? texture(uLgFace4, uvw).rgb : texture(uLgFace5, uvw).rgb);
}`,
      )
      .replace("#include <map_fragment>", `#include <map_fragment>${accent ? "\ndiffuseColor.rgb = accentShift(diffuseColor.rgb);" : ""}`)
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>${accentGlow ? "\ntotalEmissiveRadiance = accentShift(totalEmissiveRadiance);" : ""}`,
      )
      .replace("void main() {", `${rim ? RIM_LIGHT_GLSL : ""}\nvoid main() {`)
      .replace("#include <opaque_fragment>", "outgoingLight *= lgReveal;\n#include <opaque_fragment>")
      .replace(
        "#include <lights_fragment_begin>",
        `// the pooled lights reaching this fragment's cell (see LightGridUniforms.reach)
int lgReachBits = 255;
// how much of the light here is shown (see cellReveal.ts)
float lgReveal = 1.0;
if (uLgReachOn > 0.5) {
  // (the surface's own normal - not the normal map's, nor a relief bump's
  // slant - snapped to its main axis: a floor looks up in its own cell even
  // at the cell's edge, a wall straight out into the cell it faces)
  vec3 lgFaceN = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  vec3 lgFaceA = abs(lgFaceN);
  vec3 lgProbe = lgFaceA.y >= max(lgFaceA.x, lgFaceA.z) ? vec3(0.0)
    : lgFaceA.x >= lgFaceA.z ? vec3(sign(lgFaceN.x), 0.0, 0.0) : vec3(0.0, 0.0, sign(lgFaceN.z));
  vec3 lgCellP = vLgWorld + lgProbe * ${REACH_PROBE.toFixed(2)};
  ivec2 lgReachSize = textureSize(uLgReach, 0);
  ivec2 lgCell = ivec2(floor(lgCellP.x + 0.5), floor(lgCellP.z + 0.5));
  if (lgCell.x >= 0 && lgCell.y >= 0 && lgCell.x < lgReachSize.x && lgCell.y < lgReachSize.y) {
    vec2 lgReachV = texelFetch(uLgReach, lgCell, 0).rg;
    lgReveal = lgReachV.g;
    // (the real lights only shine where the player looks: elsewhere it is the baked light, remembered)
    lgReachBits = lgReveal > 0.99 ? int(lgReachV.r * 255.0 + 0.5) : 0;
  }
}
${rim ? LIGHTS_BEGIN_RIM : LIGHTS_BEGIN_REACHED}
if (uLgScale > 0.0) {
vec3 lgN = inverseTransformDirection(
    normal, viewMatrix
);

vec3 lgGeomN = normalize(
    inverseTransformDirection(
        nonPerturbedNormal, viewMatrix
    )
);

vec3 lgP = vLgWorld + lgGeomN * 0.06;
  vec3 lgUvw = vec3((lgP.x - uLgMin.x) / uLgSize.x, (lgP.z - uLgMin.z) / uLgSize.z, (lgP.y - uLgMin.y) / uLgSize.y);
  // a lightning flash (see lightning.ts): white light from its direction where the probes see that part of the
  // sky, and a little everywhere the sky is seen at all
  ${openSky ? `if (uLightningFlash > 0.0) {
    vec4 lgSkyV = texture(uLgSky, lgUvw);
    float lgZenith = texture(uLgFace0, lgUvw).a;
    float lgSeen = uLightningIndex < 1.5 ? lgSkyV.r : uLightningIndex < 2.5 ? lgSkyV.g : uLightningIndex < 3.5 ? lgSkyV.b : lgSkyV.a;
    float lgAll = (lgZenith + lgSkyV.r + lgSkyV.g + lgSkyV.b + lgSkyV.a) * 0.2;
    vec3 lgFlash = vec3(0.86, 0.91, 1.0) * uLightningFlash;
    irradiance += lgFlash * ${LIGHTNING_AMBIENT.toFixed(2)} * lgAll * ${LIGHTNING_STRENGTH.toFixed(1)};
    if (lgSeen > 0.0) {
      IncidentLight lgBolt;
      lgBolt.color = lgFlash * lgSeen * ${LIGHTNING_STRENGTH.toFixed(1)};
      lgBolt.direction = normalize((viewMatrix * vec4(uLightningDir, 0.0)).xyz);
      lgBolt.visible = true;
      RE_Direct(lgBolt, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }
  }` : ""}
  if (uLgMode < 0.5) {
    irradiance += lgCube(lgN, lgUvw) * uLgScale;${rim ? RIM_LIGHT_CUBE_GLSL : ""}
    // the metal's sheen: the light the view reflects off the surface -
    // from the same cube, the other way round (a soft stand-in for the
    // lights' highlights, which the cube has none of)
    vec3 lgR = inverseTransformDirection(
        reflect(-geometryViewDir, normal),
        viewMatrix
    );
    radiance += lgCube(lgR, lgUvw) * uLgScale * LG_SHEEN * uLgReflectionMask;
  } else {
    // the ambient part, and the main part as a real light from its
    // direction - shaded (highlights too) as the real lights are
    if (uLgSplit > 0.5) {
      vec3 lgUvw2 = vec3((lgP.x - uLgMin2.x) / uLgSize2.x, (lgP.z - uLgMin2.z) / uLgSize2.z, (lgP.y - uLgMin2.y) / uLgSize2.y);
      irradiance += texture(uLgFace3, lgUvw2).rgb * uLgScale;
    } else {
      irradiance += texture(uLgFace0, lgUvw).rgb * uLgScale;
    }
    vec3 lgDir = texture(uLgFace2, lgUvw).xyz;
    float lgLen = length(lgDir);
    if (lgLen > 1e-3) {
      IncidentLight lgMain;
      lgMain.color = texture(uLgFace1, lgUvw).rgb * uLgScale;
      lgMain.direction = normalize((viewMatrix * vec4(lgDir / lgLen, 0.0)).xyz);
      lgMain.visible = true;
      RE_Direct(lgMain, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);${rim ? "\n#ifdef RIM_LIGHT\nif (uRimLight > 0.0) rimBy(lgMain.direction, lgMain.color);\n#endif" : ""}
    }
    if (uLgReflectionStrength * uLgReflectionMask > 0.0) {
      vec3 lgR = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
      radiance += lgReflection(lgR, lgP, material.roughness)
          * uLgScale * uLgReflectionStrength * uLgReflectionMask;
    }
  }
}${rim ? RIM_END : ""}`,
      );
  };
  material.needsUpdate = true;
}
