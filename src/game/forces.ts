// A force field put down in a map (a smoke emitter with effect "force", see SmokeSpec): it makes nothing itself, it
// moves the particles of the emitters around it - motes, petals, fireflies, smoke. Switched like any emitter.

export interface ForceSpec {
  // how far it is felt (world units), fading towards its edge
  radius: number;
  // towards its middle (an attractor, a vacuum; negative: pushing away)
  pull: number;
  // round its middle (a whirl; negative: the other way)
  whirl: number;
  // restless eddies
  turbulence: number;
  // downwards (negative: lifting)
  gravity: number;
}

export const FORCE_DEFAULTS: ForceSpec = { radius: 1.5, pull: 1, whirl: 0, turbulence: 0, gravity: 0 };

export const FORCE_LIMITS = {
  radius: [0.3, 6], pull: [-3, 3], whirl: [-3, 3], turbulence: [0, 3], gravity: [-3, 3],
} as const satisfies Record<keyof ForceSpec, readonly [number, number]>;

export function forceOf(raw: Partial<ForceSpec> | undefined): ForceSpec {
  const out = { ...FORCE_DEFAULTS };
  for (const key of Object.keys(FORCE_LIMITS) as (keyof ForceSpec)[]) {
    const v = raw?.[key];
    const [min, max] = FORCE_LIMITS[key];
    if (typeof v === "number" && Number.isFinite(v)) out[key] = Math.min(max, Math.max(min, v));
  }
  return out;
}

export type Force = ForceSpec & { x: number; y: number; z: number };

// what a vacuum takes in is gone this near its middle
const SWALLOWED = 0.08;

// The speed the fields give a particle at a spot (added up into `out`); true when a vacuum has it.
export function forceAt(forces: readonly Force[], x: number, y: number, z: number, time: number, out: [number, number, number]): boolean {
  out[0] = out[1] = out[2] = 0;
  let swallowed = false;
  for (const f of forces) {
    const dx = f.x - x, dy = f.y - y, dz = f.z - z;
    const d = Math.hypot(dx, dy, dz);
    if (d >= f.radius) continue;
    if (f.pull > 0 && d < SWALLOWED) swallowed = true;
    const w = 1 - d / f.radius;
    // (not past the middle in one step, however near)
    const pull = (f.pull * w * 0.9) / Math.max(d, 0.15);
    const flat = Math.max(Math.hypot(dx, dz), 0.15);
    const whirl = (f.whirl * w * 1.2) / flat;
    out[0] += dx * pull + dz * whirl;
    out[1] += dy * pull - f.gravity * w * 0.6;
    out[2] += dz * pull - dx * whirl;
    if (f.turbulence > 0) {
      const eddy = f.turbulence * w * 0.4;
      out[0] += eddy * Math.sin(y * 7 + time * 2.1) * Math.cos(z * 5 - time * 1.3);
      out[1] += eddy * Math.sin(z * 6 + time * 1.7) * Math.cos(x * 8 + time * 1.1);
      out[2] += eddy * Math.sin(x * 5 - time * 1.9) * Math.cos(y * 6 + time * 1.5);
    }
  }
  return swallowed;
}
