// A lightning bolt's shape (see lightning.ts, drawn by the sky shader in viewport/sky.ts): a jagged main channel from
// high in the sky down to the horizon about the strike's azimuth, made by midpoint displacement, with 0-3 short
// branches. Points are (azimuth, elevation) in degrees, as lightningDirections.ts uses. Pure, free of three.js.

export type BoltPoint = readonly [azimuth: number, elevation: number];
/** A straight piece of the bolt and its brightness (main channel 1, branches dimmer). */
export interface BoltSegment {
  a: BoltPoint;
  b: BoltPoint;
  brightness: number;
}

/** The most segments a bolt can have (the shader's uniform array is this long). */
export const BOLT_MAX_SEGMENTS = 64;
const MAIN_DEPTH = 5; // 32 segments
const BRANCH_DEPTH = 3; // 8 segments each

/** Midpoint displacement between two points: each pass splits every segment and pushes its middle sideways. */
export function displace(a: BoltPoint, b: BoltPoint, depth: number, roughness: number, random: () => number): BoltPoint[] {
  let points: BoltPoint[] = [a, b];
  let amount = roughness;
  for (let d = 0; d < depth; d++) {
    const next: BoltPoint[] = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1];
      const q = points[i];
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      const len = Math.hypot(dx, dy) || 1;
      const off = (random() * 2 - 1) * amount * len;
      // (perpendicular to the segment)
      next.push([(p[0] + q[0]) / 2 - (dy / len) * off, (p[1] + q[1]) / 2 + (dx / len) * off]);
      next.push(q);
    }
    points = next;
    amount *= 0.62;
  }
  return points;
}

/** A new bolt about `azimuth` (degrees). `branches`: the most side branches (0 skips them, e.g. on Low). */
export function generateBolt(azimuth: number, random: () => number, branches = 3): BoltSegment[] {
  const topEl = 62 + random() * 18;
  const top: BoltPoint = [azimuth + (random() * 2 - 1) * 6, topEl];
  const bottom: BoltPoint = [azimuth + (random() * 2 - 1) * 10, 1 + random() * 3];
  const main = displace(top, bottom, MAIN_DEPTH, 0.35, random);
  const out: BoltSegment[] = [];
  for (let i = 1; i < main.length; i++) out.push({ a: main[i - 1], b: main[i], brightness: 1 });
  const count = Math.max(0, Math.min(3, branches)) === 0 ? 0 : 1 + Math.floor(random() * Math.min(3, branches));
  for (let k = 0; k < count; k++) {
    const start = main[2 + Math.floor(random() * (main.length - 10))];
    const side = random() < 0.5 ? -1 : 1;
    const len = 8 + random() * 14;
    const angle = ((25 + random() * 35) * Math.PI) / 180; // below the horizontal, leaning outwards
    const end: BoltPoint = [start[0] + side * Math.cos(angle) * len, Math.max(0.5, start[1] - Math.sin(angle) * len)];
    const pts = displace(start, end, BRANCH_DEPTH, 0.4, random);
    const brightness = 0.45 + 0.25 * random();
    for (let i = 1; i < pts.length && out.length < BOLT_MAX_SEGMENTS; i++) out.push({ a: pts[i - 1], b: pts[i], brightness });
  }
  return out;
}

/** A seeded random in [0, 1) (mulberry32), for repeatable bolts in tests. */
export function boltRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
