import { isSkyCeiling, parseColor } from "../../game/lights";
import { cellAt, storeyAt, wallFaceSpans } from "../../game/mapGeometry";
import type { Direction, GameMap } from "../../game/types";
import { SKY_CEILING, SKY_FACE, type SkyOpening } from "../bakeOcclusion";
import type { SkyLight } from "../skySampling";
import type { ViewportSettings } from "./settings";

export type SkyBakeSettings = Pick<ViewportSettings,
  "skyLightIntensity" | "skyDomeIntensity" | "skyLightAzimuth" | "skyLightElevation" | "skyLightColor">;
export type SkyBakeMap = Pick<GameMap, "width" | "height" | "cells" | "textures" | "ceilingTextureAt" | "wallTextureAt" | "faceTextureAt">
  & Partial<Pick<GameMap, "floorHeights" | "ceilingHeights" | "faceLevels" | "faceLevelTextureAt">>;
export type SkyWall = (x: number, z: number, direction: Direction) => boolean;
const DIRECTIONS = ["E", "W", "S", "N"] as const;
// Legacy strengths drove overlapping point lights. Calibrate the single
// directional contribution against typical outdoor ground probes.
const SUN_STRENGTH_SCALE = 3;

// The faces with storeys textured on their own (see wallFaceSpans, storeyAt): the parts of them that show the sky,
// as [cell * 4 + side, bottom, top]. Such a face is left out of the mask, which knows whole sides only.
export function skyOpenings(map: SkyBakeMap, isSkyWall: SkyWall): SkyOpening[] {
  const out: SkyOpening[] = [];
  const { floorHeights, ceilingHeights, faceLevels, faceLevelTextureAt } = map;
  if (!faceLevels || !faceLevelTextureAt || !floorHeights || !ceilingHeights) return out;
  const geometry = { ...map, floorHeights, ceilingHeights };
  const faces = new Set(faceLevels.map((f) => `${f.x},${f.y},${f.face}`));
  for (const key of faces) {
    const [xs, ys, side] = key.split(",") as [string, string, Direction];
    const x = Number(xs), y = Number(ys);
    const base = isSkyWall(x, y, side);
    const spans = wallFaceSpans(geometry, { x, y }, side);
    for (const span of spans) {
      const anchor = span.part === "header" ? span.top : span.bottom;
      for (let k = Math.floor(span.bottom - anchor); anchor + k < span.top - 1e-6; k++) {
        const bottom = Math.max(span.bottom, anchor + k), top = Math.min(span.top, anchor + k + 1);
        if (top - bottom < 1e-6) continue;
        const own = faceLevelTextureAt(x, y, side, storeyAt(spans, (bottom + top) / 2)!);
        if (own ? own === "sky" : base) out.push([(y * map.width + x) * 4 + DIRECTIONS.indexOf(side), bottom, top]);
      }
    }
  }
  return out;
}

export function skySurfaceMask(map: SkyBakeMap, isSkyWall: SkyWall) {
  const mask = new Uint8Array(map.width * map.height);
  let hasSky = false;
  for (let z = 0; z < map.height; z++) {
    for (let x = 0; x < map.width; x++) {
      if (cellAt(map, x, z) === "wall") continue;
      const c = z * map.width + x;
      if (isSkyCeiling(map, x, z)) {
        mask[c] = SKY_CEILING;
        hasSky = true;
      }
      for (const direction of DIRECTIONS) {
        if (isSkyWall(x, z, direction)) mask[c] |= SKY_FACE[direction];
      }
    }
  }
  for (const f of map.faceLevels ?? []) mask[f.y * map.width + f.x] &= ~SKY_FACE[f.face];
  return hasSky || skyOpenings(map, isSkyWall).length ? mask : undefined;
}

export function skyLightOf(settings: SkyBakeSettings, quick: boolean): SkyLight | undefined {
  if (settings.skyLightIntensity <= 0 && settings.skyDomeIntensity <= 0) return undefined;
  return {
    color: parseColor(settings.skyLightColor) ?? 0xa8bcff,
    intensity: settings.skyLightIntensity * SUN_STRENGTH_SCALE,
    domeIntensity: settings.skyDomeIntensity,
    azimuth: settings.skyLightAzimuth,
    elevation: settings.skyLightElevation,
    quick,
  };
}
