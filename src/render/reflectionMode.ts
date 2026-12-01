import type { MapReflections } from "../game/mapReflections";

export const REFLECTION_MODES = ["off", "cubemap", "hybrid"] as const;
export type ReflectionMode = (typeof REFLECTION_MODES)[number];
export type PuddleSsrMode = "only" | "hybrid";

export function isReflectionMode(value: unknown): value is ReflectionMode {
  return REFLECTION_MODES.some(mode => mode === value);
}

export function puddleSsrMode(mode: ReflectionMode, override: string | null): PuddleSsrMode | undefined {
  if (mode === "off" || override === "off") return undefined;
  if (override === "only" || override === "hybrid") return override;
  return mode === "hybrid" ? "hybrid" : undefined;
}

export function surfaceSsrScope(mode: ReflectionMode, enabled: boolean, override: string | null) {
  if (mode === "off" || override === "off") return undefined;
  if (override === "all" || override === "wall" || override === "floor" || override === "ceiling") return override;
  return enabled ? "all" : undefined;
}
export function effectiveReflectionModes(
  map: MapReflections, hasRoomReceiver: boolean,
  graphics: { reflectionMode: ReflectionMode; surfaceSsr: boolean },
  puddleOverride: string | null = null, surfaceOverride: string | null = null,
) {
  const roomForMap = map.roomReflections ?? hasRoomReceiver;
  const mode = graphics.reflectionMode;
  const surfaceScope = map.surfaceSsr && graphics.surfaceSsr ? surfaceSsrScope(mode, true, surfaceOverride) : undefined;
  return {
    roomForMap,
    roomCapture: roomForMap && mode !== "off",
    puddleSsr: puddleSsrMode(mode, puddleOverride),
    surfaceSsr: surfaceScope === "all" && surfaceOverride !== "all" ? "wallsAndFloors" as const : surfaceScope,
  };
}
