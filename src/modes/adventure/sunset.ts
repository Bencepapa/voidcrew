// The sun going down slowly as the figure walks into one part of a map, and
// coming up again in another. Only what is drawn each frame changes: the sun's
// height and colour, the sky's, and how strong the map's lights are - nothing
// is baked again.

import * as THREE from "three";
import type { GameMap, Vec2 } from "../../game/types";
import type { ViewportSettings } from "../../render/viewport/settings";

export const SUNSET_SECONDS = 30;

export type SunCommand = "down" | "up";

// cells that set the sun going, for a map whose triggers don't say
const ZONES: Record<string, (cell: Vec2) => SunCommand | null> = {
  // the street: east (towards the sun) is evening, back west in the town it is day
  "tesztsztori-pointandclick": ({ x }) => (x >= 11 ? "down" : x <= 5 ? "up" : null),
};

// what stepping into `cell` tells the sun: a map's own "enter" triggers with
// "sun:down" / "sun:up" win over the table above
export function sunCommandAt(map: GameMap, cell: Vec2): SunCommand | null {
  const own = (map.triggers ?? []).filter((t) => t.on === "enter" && t.do.some((a) => a.startsWith("sun:")));
  if (!own.length) return ZONES[map.id]?.(cell) ?? null;
  const here = own.find((t) => t.x === cell.x && t.y === cell.y)?.do.find((a) => a.startsWith("sun:"));
  return here === "sun:down" ? "down" : here === "sun:up" ? "up" : null;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixColor = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

// the painted sky's panes, following the fog colour's change (linear colour)
export function duskSkyTint(day: ViewportSettings, t: number): [number, number, number] {
  const from = new THREE.Color(day.fogColor);
  const to = new THREE.Color("#4a3a5e");
  const scale = (a: number, b: number) => mix(1, b / Math.max(a, 0.02), t);
  return [scale(from.r, to.r), scale(from.g, to.g), scale(from.b, to.b)];
}

// the settings that differ at `t` of the way to dusk (0: as the map has it)
export function duskLook(day: ViewportSettings, t: number): Partial<ViewportSettings> {
  return {
    skyLightElevation: mix(day.skyLightElevation, -2, t),
    skyLightColor: mixColor(day.skyLightColor, "#ff5a20", t),
    fogColor: mixColor(day.fogColor, "#4a3a5e", t),
    mapLightIntensity: day.mapLightIntensity * mix(1, 0.6, t),
    ambientIntensity: day.ambientIntensity * mix(1, 0.7, t),
    sunBeamStrength: day.sunBeamStrength * (1 - t),
  };
}
