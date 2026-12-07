import type { MapFile } from "../game/mapFormat";
import type { ViewportSettings } from "../render/viewport/settings";

export type TimeOfDayLighting = Pick<ViewportSettings, "skyLightColor" | "skyLightElevation" | "skyLightIntensity">;

export function suggestTimeOfDay(lighting: TimeOfDayLighting): MapFile["timeOfDay"] {
  const { skyLightColor: color, skyLightElevation: elevation, skyLightIntensity: intensity } = lighting;
  if (intensity <= 0 || !/^#[0-9a-f]{6}$/i.test(color)) return undefined;
  const red = parseInt(color.slice(1, 3), 16);
  const blue = parseInt(color.slice(5, 7), 16);

  // Match the broad lighting cues of the editor's sky presets.
  if (blue - red >= 48 && intensity <= 0.75) return "night";
  if (red - blue >= 64 && elevation <= 20) return "dusk";
  if (red >= blue && elevation >= 30 && intensity >= 1) return "day";
  return undefined;
}
