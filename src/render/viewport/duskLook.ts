import * as THREE from "three";
import type { ViewportSettings } from "./settings";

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
