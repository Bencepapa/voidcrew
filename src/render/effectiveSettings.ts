// What is really drawn: the map's wishes (render values in the settings) held back by the player's and the
// device's choices. A map can never switch on what the device or the player has switched off; it only says
// whether a feature makes sense on that deck. The settings state keeps the map's values (the editor edits
// those); only the viewport gets the result.
import type { ViewportSettings } from "./viewport/settings";
import { effectiveReflectionModes } from "./reflectionMode";
import { playerFisheyeStrength } from "./playerFisheye";

export type EffectiveInput = Pick<ViewportSettings,
  "sunBeams" | "playerSunBeams" | "bobEnabled" | "playerBob" | "bloom" | "deviceBloom" | "glowStrength" | "playerBloom" |
  "probeReflections" | "reflectionMode" | "surfaceSsr" | "bakedLights" | "fisheye">;

// `mapFisheye`: the map's own lens, which the player's adds to
export function effectiveSettings<T extends EffectiveInput>(s: T, mapFisheye = 0): T {
  return {
    ...s,
    sunBeams: s.sunBeams && s.playerSunBeams,
    bobEnabled: s.bobEnabled && s.playerBob > 0,
    probeReflections: effectiveReflectionModes({}, false, s).probe,
    // (absent: the glow strength decides, see mapGlowStrength)
    bloom: s.deviceBloom ? s.bloom : false,
    glowStrength: s.glowStrength * s.playerBloom,
    fisheye: playerFisheyeStrength(s.fisheye) + mapFisheye,
  };
}
