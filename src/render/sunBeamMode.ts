// How the sun's shafts are drawn: as stacked faint slices (the long-standing way), or by marching each pixel's line of
// sight through one box holding the shaft (no planes to show, fewer layers to blend). See sunBeams.ts.
export const SUN_BEAM_MODES = ["slices", "raymarch"] as const;
export type SunBeamMode = (typeof SUN_BEAM_MODES)[number];

export function isSunBeamMode(value: unknown): value is SunBeamMode {
  return SUN_BEAM_MODES.some((mode) => mode === value);
}

// the saved setting, unless the URL (?sunBeams=slices|raymarch) names one
export function effectiveSunBeamMode(setting: unknown, override: string | null): SunBeamMode {
  if (isSunBeamMode(override)) return override;
  return isSunBeamMode(setting) ? setting : "raymarch";
}

// steps along each line of sight through a shaft's box: 16 on the light settings up to 24 on the full ones
export function raymarchSteps(quality: number): number {
  const q = Number.isFinite(quality) ? Math.min(1, Math.max(0, quality)) : 1;
  return Math.round(16 + 8 * q);
}
