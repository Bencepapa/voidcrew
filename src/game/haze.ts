// Heat haze put down in a map (a smoke emitter with effect "haze", see SmokeSpec): the picture behind it shimmers.
// It rises from the marker; seen from any side it is a soft upright oval (the mask of the distortion).

export interface HazeSpec {
  // world units, and wall heights for how high it rises
  width: number;
  height: number;
  strength: number;
  // how fast the warm air climbs
  speed: number;
}

export const HAZE_DEFAULTS: HazeSpec = { width: 0.8, height: 0.7, strength: 1, speed: 1 };

export const HAZE_LIMITS = {
  width: [0.1, 6], height: [0.1, 3], strength: [0.1, 3], speed: [0, 3],
} as const satisfies Record<keyof HazeSpec, readonly [number, number]>;

export function hazeOf(raw: Partial<HazeSpec> | undefined): HazeSpec {
  const out = { ...HAZE_DEFAULTS };
  for (const key of Object.keys(HAZE_LIMITS) as (keyof HazeSpec)[]) {
    const v = raw?.[key];
    const [min, max] = HAZE_LIMITS[key];
    if (typeof v === "number" && Number.isFinite(v)) out[key] = Math.min(max, Math.max(min, v));
  }
  return out;
}
