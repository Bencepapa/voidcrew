// A placed light shaft (a smoke emitter with effect "beam", see SmokeSpec): its own way, shape and strength, whatever
// the sun does. This is its shape: shared by the drawing (render/sunBeams.ts) and the baked light it throws.

export interface BeamSpec {
  // which way it points (degrees: 0 north, 90 east) and how far up from level (-90: straight down)
  yaw: number;
  pitch: number;
  // how far it reaches (cells), and its cross-section where it starts
  length: number;
  width: number;
  height: number;
  // an oval (else a rectangle)
  round: boolean;
  // it starts on a wall: its cross-section stands upright, as a window does, however steeply the shaft comes down (`height`
  // is then that of the window). Else the cross-section is square to the way it points.
  upright: boolean;
  // how much wider it gets: at its end (1 + flare) times its start
  flare: number;
  // the visible shaft, the dust in it, how much its haze swirls (0: even)
  strength: number;
  dust: number;
  // its motes' size and how solid they are (factors)
  dustSize: number;
  dustOpacity: number;
  swirl: number;
  // a steady stream the dust goes with (world units per second; 0: it only hangs about), which way and how far up
  drift: number;
  driftYaw: number;
  driftPitch: number;
  // the light it throws on what it meets (0: only the shaft)
  light: number;
}

export const BEAM_DEFAULTS: BeamSpec = {
  yaw: 0, pitch: -90, length: 1.5, width: 0.35, height: 0.35, round: true, upright: false, flare: 0.8,
  strength: 1, dust: 1, dustSize: 1, dustOpacity: 1, swirl: 0.4, light: 0.8,
  drift: 0, driftYaw: 0, driftPitch: 0,
};
export const BEAM_COLOR = 0xffe6b0;

export const BEAM_LIMITS = {
  yaw: [0, 359], pitch: [-90, 90], length: [0.25, 8], width: [0.05, 4], height: [0.05, 3],
  flare: [0, 4], strength: [0, 3], dust: [0, 3], dustSize: [0.25, 3], dustOpacity: [0, 3], swirl: [0, 1], light: [0, 3],
  drift: [0, 2], driftYaw: [0, 359], driftPitch: [-90, 90],
} as const;

// a spec's (or a file's) values over the defaults, within their limits
export function beamOf(raw: Partial<BeamSpec> | undefined): BeamSpec {
  const out = { ...BEAM_DEFAULTS };
  for (const key of Object.keys(BEAM_LIMITS) as (keyof typeof BEAM_LIMITS)[]) {
    const v = raw?.[key];
    const [min, max] = BEAM_LIMITS[key];
    if (typeof v === "number" && Number.isFinite(v)) out[key] = Math.min(max, Math.max(min, v));
  }
  if (typeof raw?.round === "boolean") out.round = raw.round;
  if (typeof raw?.upright === "boolean") out.upright = raw.upright;
  return out;
}

export type Vec3 = [number, number, number];

// the way it points, and across and down its cross-section (unit vectors; x east, y up, z south)
export function beamAxes(yaw: number, pitch: number): { direction: Vec3; across: Vec3; down: Vec3 } {
  const a = (yaw * Math.PI) / 180, e = (pitch * Math.PI) / 180;
  const direction: Vec3 = [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
  const across: Vec3 = [Math.cos(a), 0, Math.sin(a)];
  const down: Vec3 = [
    direction[1] * across[2] - direction[2] * across[1],
    direction[2] * across[0] - direction[0] * across[2],
    direction[0] * across[1] - direction[1] * across[0],
  ];
  return { direction, across, down };
}

// (a grid's samples are a third of a cell apart: a thin beam's light reaches a little past its edge)
const LIGHT_PAD = 0.15;
const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

// how much of the beam's light a point gets (0..1), given its offset from the beam's start in world units
export function beamLightAt(beam: BeamSpec, dx: number, dy: number, dz: number): number {
  const { direction, across, down } = beamAxes(beam.yaw, beam.pitch);
  const along = dx * direction[0] + dy * direction[1] + dz * direction[2];
  const at = along / beam.length;
  if (at < 0 || at >= 1) return 0;
  const wider = 1 + beam.flare * at;
  const a = (dx * across[0] + dy * across[1] + dz * across[2]) / ((beam.width / 2) * wider + LIGHT_PAD);
  const height = beam.upright ? beam.height * Math.cos((beam.pitch * Math.PI) / 180) : beam.height;
  const b = (dx * down[0] + dy * down[1] + dz * down[2]) / ((height / 2) * wider + LIGHT_PAD);
  const r = beam.round ? Math.hypot(a, b) : Math.max(Math.abs(a), Math.abs(b));
  return (1 - smooth(0.6, 1.2, r)) * (1 - at ** 6) / wider;
}

// how far from its start its light can reach (world units)
export const beamReach = (beam: BeamSpec) =>
  Math.hypot(beam.length, (Math.max(beam.width, beam.height) / 2) * (1 + beam.flare) * 1.7 + LIGHT_PAD * 2);
