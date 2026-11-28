export const REFLECTION_MODES = ["off", "cubemap", "hybrid"] as const;
export type ReflectionMode = (typeof REFLECTION_MODES)[number];

export function isReflectionMode(value: unknown): value is ReflectionMode {
  return REFLECTION_MODES.some(mode => mode === value);
}

export function puddleSsrMode(mode: ReflectionMode, override: string | null) {
  if (mode === "off" || override === "off") return undefined;
  if (override === "only" || override === "hybrid") return override;
  return mode === "hybrid" ? "hybrid" : undefined;
}
