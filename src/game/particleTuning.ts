// What the drifting particles of an emitter can be tuned by (see SmokeSpec). Unset: as they have always looked.
export interface ParticleTuning {
  // motes and petals: how much of their colour is their own glow (1: bright even in the dark); the rest shows only
  // in the light around them
  ownLight?: number;
  // petals: how long (seconds) one lies on the floor before it is gone (0: gone at once)
  petalRest?: number;
  // fireflies: how fast they fly and blink (0: a steady light), how bright, how wide their ground is (world units)
  // and how high they go (wall heights; unset: up to the emitter's marker)
  flySpeed?: number;
  flyBlink?: number;
  flyBrightness?: number;
  flyArea?: number;
  flyHeight?: number;
}

export const PARTICLE_LIMITS = {
  ownLight: [0, 1], petalRest: [0, 20], flySpeed: [0, 4], flyBlink: [0, 4], flyBrightness: [0.1, 3], flyArea: [0.2, 8], flyHeight: [0.1, 2],
} as const satisfies Record<keyof ParticleTuning, readonly [number, number]>;

// petals are lit by their surroundings unless set otherwise (motes still glow by default)
export const PETAL_OWN_LIGHT_DEFAULT = 0;
export const PARTICLE_DEFAULTS = { ownLight: 1, petalRest: 4, flySpeed: 1, flyBlink: 1, flyBrightness: 1, flyArea: 0.9, flyHeight: 0.5 };

// a file's values, within their limits (those not given stay unset)
export function particleTuningOf(raw: ParticleTuning): ParticleTuning {
  const out: ParticleTuning = {};
  for (const key of Object.keys(PARTICLE_LIMITS) as (keyof ParticleTuning)[]) {
    const v = raw[key];
    const [min, max] = PARTICLE_LIMITS[key];
    if (typeof v === "number" && Number.isFinite(v)) out[key] = Math.min(max, Math.max(min, v));
  }
  return out;
}
