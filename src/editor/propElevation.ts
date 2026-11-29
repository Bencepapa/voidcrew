export const PROP_ELEVATION_MIN = -0.5;
export const PROP_ELEVATION_STEP = 0.05;
export const PROP_ELEVATION_FINE_STEP = 0.005;

export function nudgePropElevation(elevation: number, delta: number, max = Infinity) {
  const next = Math.round((elevation + delta) * 1000) / 1000;
  return Math.min(max, Math.max(PROP_ELEVATION_MIN, next));
}
