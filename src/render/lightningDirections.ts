// The four directions a map's lightning flashes come from (see lightning.ts): the bake tests each probe's clear view
// of the sky along them (see skyBake.ts), so a strike lights only what sees its part of the sky. Picked per map with
// a seeded random (the map id: the same every bake, so the bake cache stays valid), or set by the map's author.
// Kept free of three.js.

export type LightningAngles = readonly (readonly [azimuth: number, elevation: number])[];

export const LIGHTNING_DIRECTION_COUNT = 4;
// the least compass angle between two directions
const MIN_APART = 30;
const MIN_ELEVATION = 35;
const MAX_ELEVATION = 55;

function seededRandom(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const apart = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
};

/** The map's four (azimuth, elevation) pairs in degrees: the override when it has four, else seeded from `seed`. */
export function lightningAngles(seed: string, override?: LightningAngles): [number, number][] {
  if (override && override.length === LIGHTNING_DIRECTION_COUNT) return override.map(([a, e]) => [a, e]);
  const random = seededRandom(`lightning:${seed}`);
  const out: [number, number][] = [];
  for (let tries = 0; out.length < LIGHTNING_DIRECTION_COUNT && tries < 1000; tries++) {
    const azimuth = Math.round(random() * 360) % 360;
    const elevation = Math.round(MIN_ELEVATION + random() * (MAX_ELEVATION - MIN_ELEVATION));
    if (out.every(([a]) => apart(a, azimuth) >= MIN_APART)) out.push([azimuth, elevation]);
  }
  // (cannot happen in practice: four 30-degree gaps fit easily)
  while (out.length < LIGHTNING_DIRECTION_COUNT) out.push([out.length * 90, 45]);
  return out;
}

/** A direction toward the sky (y up, world units; compass 0 = north = -z), as the sun's (see skySampling.ts). */
export function lightningVector(azimuth: number, elevation: number): [number, number, number] {
  const az = (azimuth * Math.PI) / 180;
  const el = (Math.max(0, Math.min(90, elevation)) * Math.PI) / 180;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
}

export { MIN_APART as LIGHTNING_MIN_APART, MIN_ELEVATION as LIGHTNING_MIN_ELEVATION, MAX_ELEVATION as LIGHTNING_MAX_ELEVATION };
