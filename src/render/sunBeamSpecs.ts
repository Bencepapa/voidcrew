// Where the sun shines in through the holes of "sky behind" textures (see skyHoles.ts): per opening the rectangle
// around its holes and how far its light reaches into the room. World units: x, z in cells, y in height.
import { beamAxes, type BeamSpec } from "../game/beams";
import { cellAt, ceilingHeight, floorHeight } from "../game/mapGeometry";
import { DIR_VECTOR } from "../game/movement";
import { createSkyRayTest, type LightBakeMap, type Occluders } from "./bakeOcclusion";
import { beamRange, createBeamReach, type BeamReachMap } from "./beamReach";
import { SKY_MASK } from "./skyHoles";
import { sunDirection, type SkyDirection, type SkyLight } from "./skySampling";

type Vec = [number, number, number];

export interface SunBeam {
  // the rectangle's corner at its picture's top left, and its edges
  origin: Vec;
  u: Vec;
  v: Vec;
  // the part of the mask it covers: u, row at the corner, and their spans
  rect: [u: number, row: number, du: number, dRow: number];
  mask: Uint8Array;
  // the way the light travels (unit), and how far
  direction: Vec;
  length: number;
  // the floor of the room it shines into
  floor: number;
  // 0..1: how much of the opening sees the sun from outside
  clear: number;
  // a placed shaft's own (see placedBeam): its shape (else the mask's holes), colour, strength, how much wider it
  // gets, and its factors for dust and swirling
  shape?: "round" | "rect";
  color?: number;
  strength?: number;
  flare?: number;
  dust?: number;
  dustSize?: number;
  dustOpacity?: number;
  swirl?: number;
  // the stream its dust goes with (world units per second)
  drift?: Vec;
  // holes of the mask within the rectangle, as 0..1 across and down it
  holes: [number, number][];
}

const SIDES = ["E", "W", "S", "N"] as const;
export const MAX_BEAM_LENGTH = 6;
const MAX_BEAMS = 40;
const SAMPLES = 9;
const INSET = 0.01;
// Nearby occluders reshape the opening. Farther ones limit how far its light reaches.
const NEAR_BLOCK_DISTANCE = 1.5;

function holeIndices(mask: Uint8Array, rowFrom: number, rowTo: number) {
  const found: number[] = [];
  let left = SKY_MASK, right = 0;
  const top = Math.min(rowFrom, rowTo), bottom = Math.max(rowFrom, rowTo);
  for (let j = 0; j < SKY_MASK; j++) {
    const row = (j + 0.5) / SKY_MASK;
    if (row < top || row > bottom) continue;
    for (let col = 0; col < SKY_MASK; col++) {
      const i = j * SKY_MASK + col;
      if (mask[i]) continue;
      found.push(i);
      left = Math.min(left, col); right = Math.max(right, col);
    }
  }
  return { found, left, right };
}

// the whole of a round or square cross-section, as spots for the dust
const spotsIn = (round: boolean) => {
  const found: [number, number][] = [];
  for (let j = 0; j < SKY_MASK; j++) {
    for (let i = 0; i < SKY_MASK; i++) {
      const u = (i + 0.5) / SKY_MASK, v = (j + 0.5) / SKY_MASK;
      if (!round || Math.hypot(u - 0.5, v - 0.5) < 0.45) found.push([u, v]);
    }
  }
  return found;
};
const ROUND_SPOTS = spotsIn(true), RECT_SPOTS = spotsIn(false);
const NO_MASK = new Uint8Array(SKY_MASK * SKY_MASK);

// A shaft put down in the editor, from its start (world units): as far as it reaches, cut where its middle meets
// something.
export function placedBeam(map: BeamReachMap, occluders: Occluders, wallHeight: number, start: Vec, spec: BeamSpec, color: number): SunBeam | undefined {
  const axes = beamAxes(spec.yaw, spec.pitch), { direction, across } = axes;
  const down: Vec = spec.upright ? [0, -1, 0] : axes.down;
  const stop = createBeamReach(map, occluders, wallHeight, direction)(...start, spec.length);
  if (stop < 0.1 || spec.strength + spec.dust <= 0) return undefined;
  const origin = start.map((v, i) => v - (across[i] * spec.width + down[i] * spec.height) / 2) as Vec;
  const cx = Math.round(start[0]), cz = Math.round(start[2]);
  const end = Math.round(start[0] + direction[0] * stop), endZ = Math.round(start[2] + direction[2] * stop);
  const floorAt = cellAt(map, end, endZ) === "floor" ? floorHeight(map, end, endZ) : floorHeight(map, cx, cz);
  return {
    origin,
    u: across.map((v) => v * spec.width) as Vec,
    v: down.map((v) => v * spec.height) as Vec,
    rect: [0, 0, 1, 1],
    mask: NO_MASK,
    direction, length: stop, floor: floorAt * wallHeight, clear: 1,
    holes: spec.round ? ROUND_SPOTS : RECT_SPOTS,
    shape: spec.round ? "round" : "rect",
    color, strength: spec.strength,
    // (it widens by its own length: cut short, it has widened less)
    flare: spec.flare * (stop / spec.length),
    dust: spec.dust, dustSize: spec.dustSize, dustOpacity: spec.dustOpacity, swirl: spec.swirl,
    drift: beamAxes(spec.driftYaw, spec.driftPitch).direction.map((v) => v * spec.drift) as Vec,
  };
}

export function sunBeamsOf(map: LightBakeMap, occluders: Occluders, wallHeight: number, sky: SkyLight): SunBeam[] {
  const holes = map.skyHoles;
  if (!holes || sky.intensity <= 0) return [];
  const sun = sunDirection(sky.azimuth, sky.elevation);
  const direction: Vec = [-sun[0], -sun[1], -sun[2]];
  const sunRay: SkyDirection = [sun[0], sun[1] / wallHeight, sun[2]];
  const clearLine = createSkyRayTest(map, occluders);
  const reach = createBeamReach(map, occluders, wallHeight, direction);
  const beams: SunBeam[] = [];

  // `at`: the world point of a spot of the picture; `inward`: from the opening into its room
  const add = (mask: Uint8Array, rowFrom: number, rowTo: number, at: (u: number, row: number) => Vec, inward: Vec, floor: number) => {
    const { found: open, left, right: rightCol } = holeIndices(mask, rowFrom, rowTo);
    if (!open.length) return;
    const ox = inward[0] * INSET, oy = inward[1] * INSET, oz = inward[2] * INSET;
    const [x0, y0, z0] = at(0, 0), [xu, yu, zu] = at(1, 0), [xv, yv, zv] = at(0, 1);
    const ux = xu - x0, uy = yu - y0, uz = zu - z0, vx = xv - x0, vy = yv - y0, vz = zv - z0;
    const insetX = x0 + ox, insetY = y0 + oy, insetZ = z0 + oz;
    let clear = 0;
    const tries = Math.min(SAMPLES, open.length);
    for (let k = 0; k < tries; k++) {
      const i = open[Math.floor((k + 0.5) * open.length / tries)];
      const u = (i % SKY_MASK + 0.5) / SKY_MASK, row = (Math.floor(i / SKY_MASK) + 0.5) / SKY_MASK;
      const [x, y, z] = at(u, row);
      if (clearLine(x + ox, (y + oy) / wallHeight, z + oz, sunRay)) clear++;
    }
    if (!clear) return;

    const beamMask = mask.slice();
    const inset = (u: number, row: number): Vec => {
      const [x, y, z] = at(u, row);
      return [x + ox, y + oy, z + oz];
    };
    const first = Math.floor(open[0] / SKY_MASK), last = Math.floor(open[open.length - 1] / SKY_MASK);
    const { cap, canBlockNear, mayBlock } = beamRange(map, occluders, wallHeight,
      inset((left + 0.5) / SKY_MASK, (first + 0.5) / SKY_MASK),
      inset((rightCol + 0.5) / SKY_MASK, (last + 0.5) / SKY_MASK), direction, MAX_BEAM_LENGTH, NEAR_BLOCK_DISTANCE);
    let kept = 0, length = 0;
    let minU = Infinity, maxU = -Infinity;
    for (const i of open) {
      const column = i % SKY_MASK;
      const u = (column + 0.5) / SKY_MASK, row = (Math.floor(i / SKY_MASK) + 0.5) / SKY_MASK;
      const x = insetX + u * ux + row * vx, y = insetY + u * uy + row * vy, z = insetZ + u * uz + row * vz;
      // Once a ray reaches the cap, the remaining rays only need to check the near blockers.
      const capped = length >= cap - 1e-8;
      const stop = capped && !mayBlock(x, y, z) ? length :
        reach(x, y, z, capped ? NEAR_BLOCK_DISTANCE + 1e-6 : cap, NEAR_BLOCK_DISTANCE);
      if (stop < 0) {
        beamMask[i] = 1;
        continue;
      }
      open[kept++] = i;
      length = Math.max(length, stop);
      minU = Math.min(minU, column); maxU = Math.max(maxU, column);
      if (!canBlockNear && length >= cap - 1e-8) {
        kept = open.length;
        minU = left; maxU = rightCol;
        break;
      }
    }
    if (!kept || length < 0.1) return;
    open.length = kept;
    const u0 = minU / SKY_MASK, u1 = (maxU + 1) / SKY_MASK;
    const r0 = Math.max(Math.min(rowFrom, rowTo), Math.floor(open[0] / SKY_MASK) / SKY_MASK);
    const r1 = Math.min(Math.max(rowFrom, rowTo), (Math.floor(open[kept - 1] / SKY_MASK) + 1) / SKY_MASK);
    const origin = at(u0, r0), right = at(u1, r0), down = at(u0, r1);
    beams.push({
      origin,
      u: [right[0] - origin[0], right[1] - origin[1], right[2] - origin[2]],
      v: [down[0] - origin[0], down[1] - origin[1], down[2] - origin[2]],
      rect: [u0, r0, u1 - u0, r1 - r0],
      mask: beamMask, direction, length, floor, clear: clear / tries,
      holes: open.map((i) => [
        ((i % SKY_MASK + 0.5) / SKY_MASK - u0) / (u1 - u0),
        ((Math.floor(i / SKY_MASK) + 0.5) / SKY_MASK - r0) / (r1 - r0),
      ]),
    });
  };

  for (const [face, bottom, top, rowTop, rowBottom, mask] of holes.faces) {
    const cell = Math.floor(face / 4), side = face % 4;
    const out = DIR_VECTOR[SIDES[side]];
    // (the sun has to be on the far side of the wall)
    if (sun[0] * out.x + sun[2] * out.y <= 0.05) continue;
    const x = cell % map.width, z = Math.floor(cell / map.width);
    const alongX = out.y !== 0;
    add(holes.masks[mask], rowTop, rowBottom, (u, row) => {
      const k = u - 0.5;
      const dx = alongX ? -out.y * k : out.x * 0.5;
      const dz = alongX ? out.y * 0.5 : out.x * k;
      return [x + dx, (top - ((row - rowTop) / (rowBottom - rowTop)) * (top - bottom)) * wallHeight, z + dz];
    }, [-out.x, 0, -out.y], floorHeight(map, x, z) * wallHeight);
  }
  if (sun[1] > 0.05) {
    for (const [cell, mask] of holes.ceilings) {
      const x = cell % map.width, z = Math.floor(cell / map.width);
      add(holes.masks[mask], 0, 1, (u, row) => [x + u - 0.5, ceilingHeight(map, x, z) * wallHeight, z + 0.5 - row], [0, -1, 0], floorHeight(map, x, z) * wallHeight);
    }
  }
  return beams.sort((a, b) => b.clear * b.holes.length - a.clear * a.holes.length).slice(0, MAX_BEAMS);
}
