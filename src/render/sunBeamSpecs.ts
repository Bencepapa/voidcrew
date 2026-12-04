// Where the sun shines in through the holes of "sky behind" textures (see skyHoles.ts): per opening the rectangle
// around its holes and how far its light reaches into the room. World units: x, z in cells, y in height.
import { beamAxes, type BeamSpec } from "../game/beams";
import { cellAt, ceilingHeight, floorHeight } from "../game/mapGeometry";
import type { GameMap } from "../game/types";
import { DIR_VECTOR } from "../game/movement";
import { createSkyRayTest, type LightBakeMap, type Occluders } from "./bakeOcclusion";
import { SKY_MASK } from "./skyHoles";
import { sunDirection, type SkyDirection, type SkyLight } from "./skySampling";

type Vec = [number, number, number];
type ReachMap = Pick<GameMap, "cells" | "floorHeights" | "ceilingHeights" | "width" | "height">;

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
const STEP = 0.05;
const INSET = 0.01;

function holesIn(mask: Uint8Array, rowFrom: number, rowTo: number) {
  const found: [number, number][] = [];
  for (let j = 0; j < SKY_MASK; j++) {
    const row = (j + 0.5) / SKY_MASK;
    if (row < Math.min(rowFrom, rowTo) || row > Math.max(rowFrom, rowTo)) continue;
    for (let i = 0; i < SKY_MASK; i++) if (!mask[j * SKY_MASK + i]) found.push([(i + 0.5) / SKY_MASK, row]);
  }
  return found;
}

// how far light gets from a point along a way before it meets a wall, a floor or a ceiling
export function beamStop(map: ReachMap, wallHeight: number, from: Vec, direction: Vec, limit: number) {
  let t = 0;
  for (; t < limit; t += STEP) {
    const x = from[0] + direction[0] * t, y = (from[1] + direction[1] * t) / wallHeight, z = from[2] + direction[2] * t;
    const cx = Math.round(x), cz = Math.round(z);
    const cell = cellAt(map, cx, cz);
    if (cell === undefined || cell === "wall" || y < floorHeight(map, cx, cz) - 0.02 || y > ceilingHeight(map, cx, cz) + 0.02) break;
  }
  return Math.min(t, limit);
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
export function placedBeam(map: ReachMap, wallHeight: number, start: Vec, spec: BeamSpec, color: number): SunBeam | undefined {
  const { direction, across, down } = beamAxes(spec.yaw, spec.pitch);
  const stop = beamStop(map, wallHeight, start, direction, spec.length);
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
  const beams: SunBeam[] = [];

  // `at`: the world point of a spot of the picture; `inward`: from the opening into its room
  const add = (mask: Uint8Array, rowFrom: number, rowTo: number, at: (u: number, row: number) => Vec, inward: Vec, floor: number) => {
    const open = holesIn(mask, rowFrom, rowTo);
    if (!open.length) return;
    const half = 0.5 / SKY_MASK;
    const u0 = Math.min(...open.map((h) => h[0])) - half, u1 = Math.max(...open.map((h) => h[0])) + half;
    const r0 = Math.max(Math.min(rowFrom, rowTo), Math.min(...open.map((h) => h[1])) - half);
    const r1 = Math.min(Math.max(rowFrom, rowTo), Math.max(...open.map((h) => h[1])) + half);
    let clear = 0, length = 0;
    const tries = Math.min(SAMPLES, open.length);
    for (let k = 0; k < tries; k++) {
      const [u, row] = open[Math.floor((k + 0.5) * open.length / tries)];
      const p = at(u, row);
      const from: Vec = [p[0] + inward[0] * INSET, p[1] + inward[1] * INSET, p[2] + inward[2] * INSET];
      if (!clearLine(from[0], from[1] / wallHeight, from[2], sunRay)) continue;
      clear++;
      length = Math.max(length, beamStop(map, wallHeight, from, direction, MAX_BEAM_LENGTH));
    }
    if (!clear || length < 0.1) return;
    const origin = at(u0, r0), right = at(u1, r0), down = at(u0, r1);
    beams.push({
      origin,
      u: [right[0] - origin[0], right[1] - origin[1], right[2] - origin[2]],
      v: [down[0] - origin[0], down[1] - origin[1], down[2] - origin[2]],
      rect: [u0, r0, u1 - u0, r1 - r0],
      mask, direction, length, floor, clear: clear / tries,
      holes: open.map(([u, row]) => [(u - u0) / (u1 - u0), (row - r0) / (r1 - r0)]),
    });
  };

  for (const [face, bottom, top, rowTop, rowBottom, mask] of holes.faces) {
    const cell = Math.floor(face / 4), side = face % 4;
    const out = DIR_VECTOR[SIDES[side]];
    // (the sun has to be on the far side of the wall)
    if (sun[0] * out.x + sun[2] * out.y <= 0.05) continue;
    const x = cell % map.width, z = Math.floor(cell / map.width);
    add(holes.masks[mask], rowTop, rowBottom, (u, row) => {
      const k = u - 0.5;
      const [dx, dz] = [[0.5, k], [-0.5, -k], [-k, 0.5], [k, -0.5]][side];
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
