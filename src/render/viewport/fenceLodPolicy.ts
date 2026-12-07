// Cells along each axis are divided at each LOD. The final level is planar
// and uses the diffuse texture's alpha to preserve the silhouette.
export const FENCE_MIN_JAMB_DEPTH = 0.003;
export const FENCE_FLAT_NEAR_LOD = 4;
const FENCE_FAR_LEVELS = [
  { distance: 1.8, divisor: 2, planar: false },
  { distance: 3, divisor: 4, planar: false },
  { distance: 4.5, divisor: 1024, planar: true },
] as const;

export function fenceFarLevelSpecs(wallDetail: number, lodScale: number, nearDivisor = 1) {
  if (!lodScale) return [];
  // (the flat card shows from ~3 cells on Low, ~4.5 on Medium, ~7 on High, ~21 on Ultra)
  const presetScale = wallDetail <= 16 ? 0.7 : wallDetail <= 32 ? 1 : 1.6;
  return FENCE_FAR_LEVELS.filter((level) => level.divisor > nearDivisor).map((level) => ({
    ...level,
    distance: level.distance * lodScale * presetScale,
  }));
}
