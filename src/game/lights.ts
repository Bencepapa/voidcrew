import { BEAM_COLOR, beamOf, beamReach, type BeamSpec } from "./beams";
import { emittersShown } from "./emitterStore";
import { ceilingHeight, floorHeight } from "./mapGeometry";
import type { GameMap, LightEffect, MapLight, SmokeSpec } from "./types";

// Placed ceiling lamps, free-standing lights, and beam lights.
export type LightKind = "ceiling" | "point" | "beam";

export interface LightSpec {
  kind: LightKind;
  // world position in grid units (x = column, z = row, cell centers on integers)
  x: number;
  z: number;
  // height in wall heights (the map's floor/ceiling units)
  y: number;
  color: number;
  intensity: number;
  // light range in world units (three.js PointLight `distance`)
  range: number;
  // its index in the map's lights (-1 for generated lights)
  source: number;
  // a free-standing one whose bulb shows in the game (see MapLight.bulb)
  bulb?: boolean;
  // not steady: a real light, not baked (see lightEffects.ts)
  effect?: LightEffect;
  // a placed shaft's light: only where the shaft goes, and baked only (see beams.ts)
  spot?: BeamSpec;
}

// "#rrggbb" as a number (undefined if it isn't one)
export function parseColor(hex: string | undefined): number | undefined {
  if (!hex || !/^#?[0-9a-fA-F]{6}$/.test(hex)) return undefined;
  return parseInt(hex.replace("#", ""), 16);
}

export function fireLightColor({ color, lightColor }: Pick<SmokeSpec, "color" | "lightColor">): number {
  const own = parseColor(lightColor);
  if (own !== undefined) return own;
  const flames = parseColor(color);
  // Neutral flames use the default orange light. 254 sRGB is just above
  // 0.99 in linear space, the renderer's original near-white threshold.
  const neutral = flames === undefined || ((flames >> 16) >= 254 && ((flames >> 8) & 255) >= 254 && (flames & 255) >= 254);
  return neutral ? 0xff7a2a : flames;
}

const DEFAULT_LAMP_COLOR = 0xfff4e0;

// the color of a map's ceiling lights (and their glowing panels)
export function lampColor(map: GameMap): number {
  return map.lightColor ? parseInt(map.lightColor.replace("#", ""), 16) : DEFAULT_LAMP_COLOR;
}

// the map's ceiling lamp in a cell (its index in map.lights), or -1
export function ownCeilingLight(map: { lights?: MapLight[] }, cell: { x: number; y: number }): number {
  return (map.lights ?? []).findIndex((l) => !l.pos && l.x === cell.x && l.y === cell.y);
}

export function isSkyCeiling(map: Pick<GameMap, "ceilingTextureAt" | "textures">, x: number, y: number): boolean {
  return (map.ceilingTextureAt?.(x, y) ?? map.textures?.ceiling) === "sky";
}

export function generateLights(map: GameMap): LightSpec[] {
  const color = lampColor(map);
  const lights: LightSpec[] = [];
  (map.lights ?? []).forEach((own, source) => {
    // a lamp in a taller room reaches further, to light its floor as well
    const extra = ceilingHeight(map, own.x, own.y) - floorHeight(map, own.x, own.y) - 1;
    const light: LightSpec = {
      kind: "ceiling",
      x: own.x,
      z: own.y,
      y: ceilingHeight(map, own.x, own.y) - 0.1,
      color: parseColor(own.color) ?? color,
      intensity: own.intensity ?? 1.6 + extra * 0.8,
      range: own.range ?? 2.4 + extra * 1.2,
      source,
      bulb: own.bulb,
      effect: own.effect,
    };
    if (own.pos) {
      const [dx, up, dz] = own.pos;
      Object.assign(light, { kind: "point", x: own.x + dx, z: own.y + dz, y: floorHeight(map, own.x, own.y) + up });
    } else if (lights.some((l) => l.kind === "ceiling" && l.x === own.x && l.z === own.y)) {
      // one lamp per ceiling
      return;
    }
    lights.push(light);
  });
  // the placed shafts that throw light, while they're on
  const shown = map.smokes?.some((s) => s.effect === "beam") ? emittersShown(map) : [];
  (map.smokes ?? []).forEach((spec, i) => {
    if (spec.effect !== "beam" || !shown[i]) return;
    const spot = beamOf(spec.beam);
    if (spot.light <= 0) return;
    lights.push({
      kind: "beam",
      x: spec.cell.x + spec.pos[0],
      z: spec.cell.y + spec.pos[2],
      y: floorHeight(map, spec.cell.x, spec.cell.y) + spec.pos[1],
      color: parseColor(spec.color) ?? BEAM_COLOR,
      intensity: spot.light,
      range: beamReach(spot),
      source: -1,
      spot,
    });
  });
  return lights;
}
